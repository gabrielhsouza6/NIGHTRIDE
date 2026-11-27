package com.projeto.musica.analise;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ReconhecimentoIndisponivelException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class AnaliseServiceTest {

	@TempDir
	Path raiz;

	ExecutorFalso executor;
	RelogioFalso relogio;
	AnaliseService servico;

	@BeforeEach
	void preparar() throws Exception {
		executor = new ExecutorFalso();
		relogio = new RelogioFalso();
		servico = new AnaliseService(raiz, executor, relogio);
		servico.iniciar();
		aguardarVerificacao(1);
	}

	@AfterEach
	void encerrar() {
		servico.encerrar();
	}

	@Test
	void aSegundaAnaliseEsperaNaFila() throws Exception {
		UUID a = servico.criar(1L, audio("a.mp3"));
		UUID b = servico.criar(1L, audio("b.mp3"));
		esperar(() -> executor.processos.size() == 1);

		assertThat(servico.consultar(1L, a).estado()).isEqualTo(EstadoAnalise.OUVINDO);
		assertThat(servico.consultar(1L, a).posicaoNaFila()).isZero();
		assertThat(servico.consultar(1L, b).estado()).isEqualTo(EstadoAnalise.NA_FILA);
		assertThat(servico.consultar(1L, b).posicaoNaFila()).isEqualTo(1);

		executor.processos.get(0).linha("{\"tipo\":\"fim\",\"idioma\":\"pt\"}");
		executor.processos.get(0).terminar();
		esperar(() -> executor.processos.size() == 2);
		assertThat(servico.consultar(1L, b).estado()).isEqualTo(EstadoAnalise.OUVINDO);
		assertThat(servico.consultar(1L, b).posicaoNaFila()).isZero();
	}

	@Test
	void progressoEPalavrasVemDoScript() throws Exception {
		UUID id = servico.criar(1L, audio("a.mp3"));
		esperar(() -> executor.processos.size() == 1);
		FalsoProcesso p = executor.processos.get(0);
		p.linha("{\"tipo\":\"inicio\",\"duracao\":185.0}");
		p.linha("{\"tipo\":\"progresso\",\"segundos\":61.0,\"palavras\":[{\"texto\":\"o\",\"inicio\":12.4,\"fim\":12.6}]}");
		esperar(() -> servico.consultar(1L, id).segundosOuvidos() == 61.0);

		AnaliseResponse r = servico.consultar(1L, id);
		assertThat(r.progresso()).isBetween(0.32, 0.34);
		assertThat(r.duracao()).isEqualTo(185.0);
		assertThat(r.palavras()).containsExactly(new PalavraOuvida("o", 12.4, 12.6));
	}

	@Test
	void terminaPronta() throws Exception {
		UUID id = servico.criar(1L, audio("a.mp3"));
		esperar(() -> executor.processos.size() == 1);
		FalsoProcesso p = executor.processos.get(0);
		p.linha("{\"tipo\":\"inicio\",\"duracao\":10.0}");
		p.linha("{\"tipo\":\"fim\",\"idioma\":\"pt\"}");
		p.terminar();
		esperar(() -> servico.consultar(1L, id).estado() == EstadoAnalise.PRONTA);

		AnaliseResponse r = servico.consultar(1L, id);
		assertThat(r.idioma()).isEqualTo("pt");
		assertThat(r.progresso()).isEqualTo(1.0);
		esperar(() -> p.destruido);
	}

	@Test
	void erroDoScriptViraErroComMensagem() throws Exception {
		Path arquivo = audio("a.mp3");
		UUID id = servico.criar(1L, arquivo);
		esperar(() -> executor.processos.size() == 1);
		FalsoProcesso p = executor.processos.get(0);
		p.linha("{\"tipo\":\"erro\",\"mensagem\":\"detalhe interno\"}");
		p.terminar();
		esperar(() -> servico.consultar(1L, id).estado() == EstadoAnalise.ERRO);

		assertThat(servico.consultar(1L, id).mensagemErro()).isEqualTo("Não foi possível analisar o áudio.");
		esperar(() -> !Files.exists(arquivo));
	}

	@Test
	void processoQueMorreSemFimViraErro() throws Exception {
		UUID id = servico.criar(1L, audio("a.mp3"));
		esperar(() -> executor.processos.size() == 1);
		executor.processos.get(0).terminar();
		esperar(() -> servico.consultar(1L, id).estado() == EstadoAnalise.ERRO);
	}

	@Test
	void cancelarMataOProcessoEApagaOArquivo() throws Exception {
		Path arquivo = audio("a.mp3");
		UUID id = servico.criar(1L, arquivo);
		esperar(() -> executor.processos.size() == 1);

		servico.cancelar(1L, id);

		esperar(() -> executor.processos.get(0).destruido);
		assertThat(Files.exists(arquivo)).isFalse();
		assertThatThrownBy(() -> servico.consultar(1L, id)).isInstanceOf(NaoEncontradoException.class);
	}

	@Test
	void cancelarNaFilaNaoChegaARodar() throws Exception {
		servico.criar(1L, audio("a.mp3"));
		Path arquivoB = audio("b.mp3");
		UUID b = servico.criar(1L, arquivoB);
		esperar(() -> executor.processos.size() == 1);

		servico.cancelar(1L, b);
		assertThat(Files.exists(arquivoB)).isFalse();
		executor.processos.get(0).terminar();
		Thread.sleep(200);
		assertThat(executor.processos).hasSize(1);
	}

	@Test
	void outroUsuarioNaoEnxerga() throws Exception {
		UUID id = servico.criar(1L, audio("a.mp3"));
		assertThatThrownBy(() -> servico.consultar(2L, id)).isInstanceOf(NaoEncontradoException.class);
		assertThatThrownBy(() -> servico.cancelar(2L, id)).isInstanceOf(NaoEncontradoException.class);
		assertThatThrownBy(() -> servico.consultar(1L, UUID.randomUUID())).isInstanceOf(NaoEncontradoException.class);
	}

	@Test
	void prontaExpiraDepoisDeUmaHora() throws Exception {
		Path arquivo = audio("a.mp3");
		UUID id = servico.criar(1L, arquivo);
		esperar(() -> executor.processos.size() == 1);
		executor.processos.get(0).linha("{\"tipo\":\"fim\",\"idioma\":\"pt\"}");
		executor.processos.get(0).terminar();
		esperar(() -> servico.consultar(1L, id).estado() == EstadoAnalise.PRONTA);

		relogio.avancar(Duration.ofMinutes(59));
		servico.manutencao();
		assertThat(servico.consultar(1L, id).estado()).isEqualTo(EstadoAnalise.PRONTA);
		assertThat(Files.exists(arquivo)).isTrue();

		relogio.avancar(Duration.ofMinutes(2));
		servico.manutencao();
		assertThatThrownBy(() -> servico.consultar(1L, id)).isInstanceOf(NaoEncontradoException.class);
		assertThat(Files.exists(arquivo)).isFalse();
	}

	@Test
	void processoPassaDeDezMinutosEMorto() throws Exception {
		UUID id = servico.criar(1L, audio("a.mp3"));
		esperar(() -> executor.processos.size() == 1);

		relogio.avancar(Duration.ofMinutes(9));
		servico.manutencao();
		assertThat(executor.processos.get(0).destruido).isFalse();

		relogio.avancar(Duration.ofMinutes(2));
		servico.manutencao();
		esperar(() -> servico.consultar(1L, id).estado() == EstadoAnalise.ERRO);
		assertThat(executor.processos.get(0).destruido).isTrue();
	}

	@Test
	void tempoNaFilaNaoContaParaOLimite() throws Exception {
		servico.criar(1L, audio("a.mp3"));
		UUID b = servico.criar(1L, audio("b.mp3"));
		esperar(() -> executor.processos.size() == 1);

		relogio.avancar(Duration.ofMinutes(8));
		executor.processos.get(0).linha("{\"tipo\":\"fim\",\"idioma\":\"pt\"}");
		executor.processos.get(0).terminar();
		esperar(() -> executor.processos.size() == 2);

		relogio.avancar(Duration.ofMinutes(8));
		servico.manutencao();
		assertThat(executor.processos.get(1).destruido).isFalse();
		assertThat(servico.consultar(1L, b).estado()).isEqualTo(EstadoAnalise.OUVINDO);
	}

	@Test
	void indisponivelRecusaCriar() throws Exception {
		executor.disponivel = false;
		servico.iniciar();
		aguardarVerificacao(2);

		assertThat(servico.disponivel()).isFalse();
		assertThatThrownBy(() -> servico.criar(1L, audio("a.mp3")))
				.isInstanceOf(ReconhecimentoIndisponivelException.class)
				.hasMessage("O reconhecimento da letra não está ativo neste servidor.");
	}

	@Test
	void indisponivelVerificaDeNovoACadaDezMinutos() throws Exception {
		executor.disponivel = false;
		servico.iniciar();
		aguardarVerificacao(2);
		int antes = executor.verificacoes;

		relogio.avancar(Duration.ofMinutes(5));
		servico.manutencao();
		assertThat(executor.verificacoes).isEqualTo(antes);

		executor.disponivel = true;
		relogio.avancar(Duration.ofMinutes(6));
		servico.manutencao();
		esperar(servico::disponivel);
	}

	@Test
	void disponivelNaoBloqueiaEnquantoAVerificacaoRoda() throws Exception {
		servico.encerrar();
		executor = new ExecutorFalso();
		executor.trava = new java.util.concurrent.CountDownLatch(1);
		servico = new AnaliseService(raiz, executor, relogio);

		servico.iniciar();
		esperar(() -> executor.verificacoes == 1);
		assertThat(servico.disponivel()).isFalse();

		executor.trava.countDown();
		esperar(servico::disponivel);
	}

	@Test
	void falhaLogaAsLinhasQueNaoSaoJson() throws Exception {
		var logger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(AnaliseService.class);
		var capturador = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
		capturador.start();
		logger.addAppender(capturador);
		try {
			UUID id = servico.criar(1L, audio("a.mp3"));
			esperar(() -> executor.processos.size() == 1);
			FalsoProcesso p = executor.processos.get(0);
			p.linha("Traceback (most recent call last):");
			p.linha("ModuleNotFoundError: No module named 'faster_whisper'");
			p.terminar();
			esperar(() -> servico.consultar(1L, id).estado() == EstadoAnalise.ERRO);

			assertThat(capturador.list).anySatisfy(e -> {
				assertThat(e.getLevel()).isEqualTo(ch.qos.logback.classic.Level.WARN);
				assertThat(e.getFormattedMessage()).contains("Traceback").contains("ModuleNotFoundError");
			});
		}
		finally {
			logger.detachAppender(capturador);
		}
	}

	@Test
	void aoSubirApagaSobrasDaPasta() throws Exception {
		Path sobra = audio("velha.mp3");
		servico.iniciar();
		assertThat(Files.exists(sobra)).isFalse();
	}

	// ---- apoio ----

	void aguardarVerificacao(int total) throws InterruptedException {
		esperar(() -> executor.verificacoes >= total && !servico.verificando());
	}

	Path audio(String nome) throws IOException {
		Path pasta = raiz.resolve("analises");
		Files.createDirectories(pasta);
		return Files.write(pasta.resolve(UUID.randomUUID() + "-" + nome), new byte[] { 1 });
	}

	static void esperar(BooleanSupplier condicao) throws InterruptedException {
		long limite = System.nanoTime() + Duration.ofSeconds(5).toNanos();
		while (!condicao.getAsBoolean()) {
			if (System.nanoTime() > limite) {
				throw new AssertionError("condição não atendida a tempo");
			}
			Thread.sleep(10);
		}
	}

	static class RelogioFalso extends Clock {

		private volatile Instant agora = Instant.parse("2026-01-01T00:00:00Z");

		void avancar(Duration d) {
			agora = agora.plus(d);
		}

		@Override
		public ZoneId getZone() {
			return ZoneId.of("UTC");
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return agora;
		}
	}

	static class ExecutorFalso implements ExecutorReconhecimento {

		final List<FalsoProcesso> processos = new CopyOnWriteArrayList<>();
		volatile boolean disponivel = true;
		volatile int verificacoes;
		volatile java.util.concurrent.CountDownLatch trava;

		@Override
		public ProcessoReconhecimento iniciar(Path audio) {
			FalsoProcesso p = new FalsoProcesso();
			processos.add(p);
			return p;
		}

		@Override
		public boolean verificar() {
			verificacoes++;
			if (trava != null) {
				try {
					trava.await();
				}
				catch (InterruptedException e) {
					Thread.currentThread().interrupt();
				}
			}
			return disponivel;
		}
	}

	static class FalsoProcesso implements ProcessoReconhecimento {

		private static final byte[] FIM = new byte[0];
		private final BlockingQueue<byte[]> fila = new LinkedBlockingQueue<>();
		volatile boolean destruido;

		void linha(String l) {
			fila.add((l + "\n").getBytes(StandardCharsets.UTF_8));
		}

		void terminar() {
			fila.add(FIM);
		}

		@Override
		public InputStream saida() {
			return new InputStream() {
				private byte[] atual = new byte[0];
				private int pos;
				private boolean fim;

				/** Devolve só o que já chegou (como um pipe), sem esperar encher o buffer do leitor. */
				@Override
				public int read(byte[] b, int off, int len) throws IOException {
					int primeiro = read();
					if (primeiro < 0) {
						return -1;
					}
					b[off] = (byte) primeiro;
					int n = 1;
					while (n < len && pos < atual.length) {
						b[off + n++] = atual[pos++];
					}
					return n;
				}

				@Override
				public int read() throws IOException {
					while (!fim && pos >= atual.length) {
						try {
							atual = fila.take();
						}
						catch (InterruptedException e) {
							throw new IOException(e);
						}
						pos = 0;
						if (atual == FIM) {
							fim = true;
						}
					}
					return fim ? -1 : atual[pos++] & 0xff;
				}
			};
		}

		@Override
		public void destruir() {
			destruido = true;
			terminar();
		}
	}
}
