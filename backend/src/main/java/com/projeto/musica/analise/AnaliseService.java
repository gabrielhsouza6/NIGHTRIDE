package com.projeto.musica.analise;

import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ReconhecimentoIndisponivelException;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Fila das análises de letra: uma por vez (uma thread), em ordem de chegada. O estado fica em memória e
 * todo acesso às {@link Analise} passa pelo lock deste serviço.
 */
@Service
public class AnaliseService {

	private static final Logger log = LoggerFactory.getLogger(AnaliseService.class);

	static final String MENSAGEM_ERRO = "Não foi possível analisar o áudio.";
	static final Duration LIMITE_PROCESSO = Duration.ofMinutes(10);
	static final Duration VALIDADE = Duration.ofHours(1);
	static final Duration INTERVALO_VERIFICACAO = Duration.ofMinutes(10);

	private final Path pasta;
	private final ExecutorReconhecimento executor;
	private final Clock relogio;
	private final Object lock = new Object();
	/** Em ordem de chegada: a posição na fila vem da ordem deste mapa. */
	private final Map<UUID, Analise> analises = new LinkedHashMap<>();
	private final ExecutorService fila = Executors.newSingleThreadExecutor(r -> {
		Thread t = new Thread(r, "analise-letra");
		t.setDaemon(true);
		return t;
	});

	/** Thread só das verificações: não atrasa a manutenção nem as análises. */
	private final ExecutorService verificador = Executors.newSingleThreadExecutor(r -> {
		Thread t = new Thread(r, "verificacao-reconhecimento");
		t.setDaemon(true);
		return t;
	});
	private final java.util.concurrent.atomic.AtomicBoolean verificando = new java.util.concurrent.atomic.AtomicBoolean();

	/** Começa falso; a primeira verificação (em segundo plano) é que liga. */
	private volatile boolean disponivel;
	private volatile Instant proximaVerificacao = Instant.MIN;

	@Autowired
	public AnaliseService(AppProperties props, ExecutorReconhecimento executor) {
		this(Path.of(props.storage().dir()).toAbsolutePath().normalize(), executor, Clock.systemUTC());
	}

	AnaliseService(Path raizArmazenamento, ExecutorReconhecimento executor, Clock relogio) {
		this.pasta = raizArmazenamento.resolve("analises");
		this.executor = executor;
		this.relogio = relogio;
	}

	/** Apaga as sobras de uma execução anterior e confere se o reconhecimento está instalado. */
	@PostConstruct
	void iniciar() {
		if (Files.isDirectory(pasta)) {
			try (var arquivos = Files.list(pasta)) {
				arquivos.filter(Files::isRegularFile).forEach(this::apagar);
			}
			catch (IOException e) {
				log.warn("Não foi possível limpar {}: {}", pasta, e.getMessage());
			}
		}
		agendarVerificacao();
	}

	@PreDestroy
	void encerrar() {
		fila.shutdownNow();
		verificador.shutdownNow();
		synchronized (lock) {
			analises.values().forEach(a -> {
				if (a.processo != null) {
					a.processo.destruir();
				}
			});
		}
	}

	public boolean disponivel() {
		return disponivel;
	}

	/** O áudio já foi copiado para STORAGE_DIR/analises; o serviço apaga o arquivo quando termina de usá-lo. */
	public UUID criar(Long usuarioId, Path audio) {
		if (!disponivel) {
			throw new ReconhecimentoIndisponivelException();
		}
		Analise analise = new Analise(usuarioId, audio);
		synchronized (lock) {
			analises.put(analise.id, analise);
		}
		try {
			fila.execute(() -> executar(analise));
		}
		catch (RejectedExecutionException e) {
			synchronized (lock) {
				analises.remove(analise.id);
			}
			apagar(audio);
			throw new ReconhecimentoIndisponivelException();
		}
		return analise.id;
	}

	public AnaliseResponse consultar(Long usuarioId, UUID id) {
		synchronized (lock) {
			Analise a = doUsuario(usuarioId, id);
			int posicao = 0;
			if (ativa(a)) {
				for (Analise outra : analises.values()) {
					if (outra == a) {
						break;
					}
					if (ativa(outra)) {
						posicao++;
					}
				}
			}
			LeitorEventos l = a.leitor;
			double progresso = a.estado == EstadoAnalise.PRONTA ? 1.0
					: l.duracao() > 0 ? Math.min(1.0, l.segundos() / l.duracao()) : 0.0;
			return new AnaliseResponse(a.estado, posicao, progresso, l.segundos(), l.duracao(), l.palavras(),
					a.estado == EstadoAnalise.PRONTA ? l.idioma() : null,
					a.estado == EstadoAnalise.ERRO ? MENSAGEM_ERRO : null);
		}
	}

	public void cancelar(Long usuarioId, UUID id) {
		synchronized (lock) {
			Analise a = doUsuario(usuarioId, id);
			analises.remove(id);
			a.cancelada = true;
			if (a.processo != null) {
				a.processo.destruir();
			}
			apagar(a.audio);
		}
	}

	/** Expira o que passou da validade, mata o processo que passou do limite e reverifica se indisponível. */
	@Scheduled(fixedDelay = 15_000)
	public void manutencao() {
		Instant agora = relogio.instant();
		synchronized (lock) {
			Iterator<Analise> it = analises.values().iterator();
			while (it.hasNext()) {
				Analise a = it.next();
				if ((a.estado == EstadoAnalise.PRONTA || a.estado == EstadoAnalise.ERRO)
						&& !agora.isBefore(a.terminouEm.plus(VALIDADE))) {
					it.remove();
					apagar(a.audio);
				}
				else if (a.estado == EstadoAnalise.OUVINDO && a.processo != null
						&& !agora.isBefore(a.inicioExecucao.plus(LIMITE_PROCESSO))) {
					log.warn("Análise {} passou de {} min rodando; matando o processo.", a.id,
							LIMITE_PROCESSO.toMinutes());
					a.processo.destruir(); // a leitura acaba sem "fim" e a análise vira ERRO
				}
			}
		}
		if (!disponivel && !agora.isBefore(proximaVerificacao)) {
			agendarVerificacao();
		}
	}

	/** Verifica numa thread própria (o script pode demorar); nunca bloqueia quem chama. */
	private void agendarVerificacao() {
		if (!verificando.compareAndSet(false, true)) {
			return;
		}
		proximaVerificacao = relogio.instant().plus(INTERVALO_VERIFICACAO);
		try {
			verificador.execute(() -> {
				try {
					disponivel = executor.verificar();
				}
				catch (RuntimeException e) {
					log.warn("Falha ao verificar o reconhecimento da letra: {}", e.toString());
					disponivel = false;
				}
				finally {
					proximaVerificacao = relogio.instant().plus(INTERVALO_VERIFICACAO);
					verificando.set(false);
				}
			});
		}
		catch (RejectedExecutionException e) {
			verificando.set(false);
		}
	}

	boolean verificando() {
		return verificando.get();
	}

	private static boolean ativa(Analise a) {
		return a.estado == EstadoAnalise.NA_FILA || a.estado == EstadoAnalise.OUVINDO;
	}

	private Analise doUsuario(Long usuarioId, UUID id) {
		Analise a = analises.get(id);
		if (a == null || !a.usuarioId.equals(usuarioId)) {
			throw new NaoEncontradoException("Análise não encontrada.");
		}
		return a;
	}

	private void executar(Analise a) {
		synchronized (lock) {
			if (a.cancelada) {
				return;
			}
			a.estado = EstadoAnalise.OUVINDO;
			a.inicioExecucao = relogio.instant();
		}
		ProcessoReconhecimento processo = null;
		try {
			processo = executor.iniciar(a.audio);
			synchronized (lock) {
				a.processo = processo;
				if (a.cancelada) {
					processo.destruir();
				}
			}
			try (BufferedReader leitor = new BufferedReader(
					new InputStreamReader(processo.saida(), StandardCharsets.UTF_8))) {
				String linha;
				while ((linha = leitor.readLine()) != null) {
					synchronized (lock) {
						a.leitor.processar(linha);
					}
				}
			}
		}
		catch (IOException | RuntimeException e) {
			log.warn("Falha lendo o reconhecimento da análise {}: {}", a.id, e.toString());
		}
		finally {
			if (processo != null) {
				processo.destruir();
			}
		}
		concluir(a);
	}

	private void concluir(Analise a) {
		synchronized (lock) {
			if (a.cancelada) {
				apagar(a.audio); // tenta de novo: no Windows o arquivo pode ter ficado preso pelo processo
				return;
			}
			a.processo = null;
			a.terminouEm = relogio.instant();
			if (a.leitor.terminou() && a.leitor.erro() == null) {
				a.estado = EstadoAnalise.PRONTA;
			}
			else {
				log.warn("Reconhecimento da análise {} falhou. Mensagem do script: {}. Saída de erro (últimas linhas):\n{}",
						a.id, a.leitor.erro(), String.join("\n", a.leitor.linhasNaoJson()));
				a.estado = EstadoAnalise.ERRO;
				apagar(a.audio);
			}
		}
	}

	private void apagar(Path arquivo) {
		try {
			Files.deleteIfExists(arquivo);
		}
		catch (IOException e) {
			log.warn("Não foi possível apagar {}: {}", arquivo, e.getMessage());
		}
	}
}
