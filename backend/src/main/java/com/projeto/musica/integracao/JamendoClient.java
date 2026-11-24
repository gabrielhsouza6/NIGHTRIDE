package com.projeto.musica.integracao;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.OrdemBusca;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

@Slf4j
@Component
public class JamendoClient {

	private static final String MSG_FALHA = "O Jamendo não respondeu.";
	private static final int LIMITE = 20;
	/** Uma consulta mais até duas repetições quando vem vazio sem contagem (ver buscar). */
	private static final int TENTATIVAS_SE_VAZIO = 3;
	/** Espera máxima pelos cabeçalhos de um áudio ou capa; o corpo não tem prazo (ver abrir). */
	private static final Duration ESPERA_CABECALHOS = Duration.ofSeconds(10);

	private final RestClient restClient;
	private final HttpClient http;
	private final AppProperties props;

	public JamendoClient(@Qualifier("jamendoRestClient") RestClient jamendoRestClient, HttpClient jamendoHttpClient,
			AppProperties props) {
		this.restClient = jamendoRestClient;
		this.http = jamendoHttpClient;
		this.props = props;
	}

	/**
	 * Até 20 faixas a partir de {@code offset}, na ordem pedida. O offset é livre (não múltiplo de 20)
	 * porque a busca intercalada só avança o que de fato usou de cada fonte.
	 */
	public PaginaJamendo buscar(String termo, Genero genero, OrdemBusca ordem, int offset) {
		RespostaJamendo resposta = consultar(termo, genero, ordem, offset);
		// O Jamendo às vezes responde "success" com 0 resultados e sem results_fullcount para uma busca
		// que, um instante depois, traz a página cheia. Vazio sem contagem pode ser essa falha: tenta de novo.
		for (int tentativa = 1; tentativa < TENTATIVAS_SE_VAZIO && vazioSemContagem(resposta); tentativa++) {
			resposta = consultar(termo, genero, ordem, offset);
		}
		List<ItemJamendo> itens = resposta.results() == null ? List.of() : resposta.results();
		List<FaixaJamendo> faixas = itens.stream().map(i -> paraFaixa(i, genero)).toList();
		Integer total = resposta.headers().resultsFullcount();
		// Sem contagem, página cheia sugere que há mais; o próximo pedido confirma.
		boolean temMais = total != null ? total > offset + faixas.size() : faixas.size() == LIMITE;
		return new PaginaJamendo(faixas, temMais);
	}

	private static boolean vazioSemContagem(RespostaJamendo r) {
		return (r.results() == null || r.results().isEmpty()) && r.headers().resultsFullcount() == null;
	}

	private RespostaJamendo consultar(String termo, Genero genero, OrdemBusca ordem, int offset) {
		RespostaJamendo resposta;
		try {
			resposta = restClient.get()
					.uri(b -> {
						Map<String, Object> vars = new HashMap<>();
						vars.put("clientId", props.jamendo().clientId());
						b.path("/tracks/")
								.queryParam("client_id", "{clientId}")
								.queryParam("format", "json")
								.queryParam("limit", LIMITE)
								.queryParam("offset", offset)
								.queryParam("include", "musicinfo")
								.queryParam("audioformat", "mp32")
								.queryParam("fullcount", "true");
						if (termo != null && !termo.isBlank()) {
							b.queryParam("search", "{termo}");
							vars.put("termo", termo);
						}
						if (genero != null && genero != Genero.OUTRO && genero.getTagJamendo() != null) {
							b.queryParam("tags", "{tag}");
							vars.put("tag", genero.getTagJamendo());
						}
						if (ordem != null && ordem.getOrdemJamendo() != null) {
							b.queryParam("order", ordem.getOrdemJamendo());
						}
						return b.build(vars);
					})
					.retrieve()
					.body(RespostaJamendo.class);
		} catch (RestClientResponseException e) {
			log.warn("Jamendo /tracks/ falhou: HTTP {}", e.getStatusCode().value());
			throw new ServicoExternoException(MSG_FALHA);
		} catch (RuntimeException e) {
			log.warn("Jamendo /tracks/ falhou: {}", descrever(e));
			throw new ServicoExternoException(MSG_FALHA);
		}
		if (resposta == null || resposta.headers() == null
				|| !"success".equalsIgnoreCase(resposta.headers().status())) {
			log.warn("Jamendo /tracks/ respondeu com status de falha no JSON");
			throw new ServicoExternoException(MSG_FALHA);
		}
		return resposta;
	}

	/**
	 * A letra que o artista enviou ao Jamendo para a faixa, ou nulo quando não há. Cerca de metade das faixas
	 * populares tem. Quebras de linha do Windows viram "\n".
	 */
	public String letra(String idExterno) {
		RespostaJamendo resposta;
		try {
			resposta = restClient.get()
					.uri(b -> b.path("/tracks/")
							.queryParam("client_id", "{clientId}")
							.queryParam("format", "json")
							.queryParam("id", "{id}")
							.queryParam("include", "lyrics")
							.build(Map.of("clientId", props.jamendo().clientId(), "id", idExterno)))
					.retrieve()
					.body(RespostaJamendo.class);
		} catch (RestClientResponseException e) {
			log.warn("Jamendo letra falhou: HTTP {}", e.getStatusCode().value());
			throw new ServicoExternoException(MSG_FALHA);
		} catch (RuntimeException e) {
			log.warn("Jamendo letra falhou: {}", descrever(e));
			throw new ServicoExternoException(MSG_FALHA);
		}
		if (resposta == null || resposta.headers() == null
				|| !"success".equalsIgnoreCase(resposta.headers().status())) {
			log.warn("Jamendo letra respondeu com status de falha no JSON");
			throw new ServicoExternoException(MSG_FALHA);
		}
		if (resposta.results() == null || resposta.results().isEmpty()) {
			return null;
		}
		return LrclibClient.limpar(resposta.results().get(0).lyrics());
	}

	/**
	 * Abre a URL absoluta sem fechar o corpo; quem chama fecha o {@code corpo}.
	 *
	 * Vai direto no HttpClient do JDK, não no RestClient: no JdkClientHttpRequestFactory o readTimeout é um prazo
	 * para a troca inteira e, quando vence, fecha o corpo mesmo no meio da leitura. Um áudio de 4 min era cortado
	 * aos 5 s e o player ficava carregando. Aqui o prazo vale só até os cabeçalhos chegarem; o corpo segue enquanto
	 * o navegador consumir, e quando ele desiste a cópia falha e o corpo é fechado.
	 */
	public StreamExterno abrir(String url, String range) {
		HttpRequest.Builder pedido = HttpRequest.newBuilder(URI.create(url)).timeout(ESPERA_CABECALHOS).GET();
		if (range != null) {
			pedido.header(HttpHeaders.RANGE, range);
		}
		HttpResponse<InputStream> res;
		try {
			res = http.send(pedido.build(), HttpResponse.BodyHandlers.ofInputStream());
		} catch (IOException e) {
			log.warn("Jamendo abrir falhou: {}", descrever(e));
			throw new ServicoExternoException(MSG_FALHA);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new ServicoExternoException(MSG_FALHA);
		}
		if (res.statusCode() < 200 || res.statusCode() >= 300) {
			fechar(res.body());
			log.warn("Jamendo abrir falhou: HTTP {} em {}", res.statusCode(), res.uri().getPath());
			throw new ServicoExternoException(MSG_FALHA);
		}
		HttpHeaders filtrados = new HttpHeaders();
		for (String nome : List.of(HttpHeaders.CONTENT_TYPE, HttpHeaders.CONTENT_LENGTH,
				HttpHeaders.CONTENT_RANGE, HttpHeaders.ACCEPT_RANGES)) {
			List<String> valores = res.headers().allValues(nome);
			if (!valores.isEmpty()) {
				filtrados.addAll(nome, valores);
			}
		}
		return new StreamExterno(res.statusCode(), filtrados, res.body());
	}

	private static void fechar(InputStream corpo) {
		try {
			corpo.close();
		} catch (IOException e) {
			// já vamos lançar a falha original
		}
	}

	private static FaixaJamendo paraFaixa(ItemJamendo i, Genero pedido) {
		List<String> generos = i.musicinfo() != null && i.musicinfo().tags() != null
				? i.musicinfo().tags().genres() : null;
		return new FaixaJamendo(
				vazioParaNulo(i.id()),
				i.name(),
				i.artistName(),
				i.duration() == null ? 0 : i.duration(),
				vazioParaNulo(i.audio()),
				vazioParaNulo(i.audiodownload()),
				Boolean.TRUE.equals(i.audiodownloadAllowed()),
				vazioParaNulo(i.image()),
				vazioParaNulo(i.licenseCcurl()),
				Genero.daTagJamendo(generos, pedido),
				data(i.releasedate()),
				info(i.musicinfo()));
	}

	/** Gêneros, clima (vartags) e instrumentos viram etiquetas; andamento e voz vêm como o Jamendo manda. */
	private static InfoMusical info(MusicInfo mi) {
		if (mi == null) {
			return InfoMusical.VAZIA;
		}
		List<String> etiquetas = new ArrayList<>();
		if (mi.tags() != null) {
			for (List<String> grupo : Arrays.asList(mi.tags().genres(), mi.tags().vartags(), mi.tags().instruments())) {
				if (grupo != null) {
					etiquetas.addAll(grupo);
				}
			}
		}
		return new InfoMusical(etiquetas, vazioParaNulo(mi.speed()), vazioParaNulo(mi.vocalinstrumental()));
	}

	/**
	 * Até {@code limite} faixas populares no mês que tenham alguma das etiquetas (gênero, clima, instrumento) ou,
	 * sem etiquetas, a do gênero. Alimenta a recomendação quando o acervo local não tem músicas parecidas o bastante.
	 */
	public List<FaixaJamendo> semelhantes(List<String> etiquetas, Genero genero, int limite) {
		boolean porEtiqueta = etiquetas != null && !etiquetas.isEmpty();
		if (!porEtiqueta && (genero == null || genero.getTagJamendo() == null)) {
			return List.of();
		}
		RespostaJamendo resposta;
		try {
			resposta = restClient.get()
					.uri(b -> {
						Map<String, Object> vars = new HashMap<>();
						vars.put("clientId", props.jamendo().clientId());
						b.path("/tracks/")
								.queryParam("client_id", "{clientId}")
								.queryParam("format", "json")
								.queryParam("limit", Math.max(1, Math.min(limite, 50)))
								.queryParam("include", "musicinfo")
								.queryParam("audioformat", "mp32")
								.queryParam("order", "popularity_month");
						if (porEtiqueta) {
							// fuzzytags: qualquer uma das etiquetas (o Jamendo separa por espaço/"+").
							b.queryParam("fuzzytags", "{etiquetas}");
							vars.put("etiquetas", String.join(" ", etiquetas));
						} else {
							b.queryParam("tags", "{tag}");
							vars.put("tag", genero.getTagJamendo());
						}
						return b.build(vars);
					})
					.retrieve()
					.body(RespostaJamendo.class);
		} catch (RestClientResponseException e) {
			log.warn("Jamendo semelhantes falhou: HTTP {}", e.getStatusCode().value());
			throw new ServicoExternoException(MSG_FALHA);
		} catch (RuntimeException e) {
			log.warn("Jamendo semelhantes falhou: {}", descrever(e));
			throw new ServicoExternoException(MSG_FALHA);
		}
		if (resposta == null || resposta.headers() == null
				|| !"success".equalsIgnoreCase(resposta.headers().status())) {
			throw new ServicoExternoException(MSG_FALHA);
		}
		List<ItemJamendo> itens = resposta.results() == null ? List.of() : resposta.results();
		return itens.stream().map(i -> paraFaixa(i, null)).toList();
	}

	/** "2012-07-04" vira data; ausente ou em outro formato vira nulo (a faixa entra como a mais antiga). */
	private static LocalDate data(String texto) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(texto.trim());
		} catch (DateTimeParseException e) {
			return null;
		}
	}

	/**
	 * Classe da exceção e a causa raiz com a mensagem dela: "RestClientException" sozinho não diz se foi
	 * tempo esgotado no meio do corpo, JSON inválido ou página HTML de proxy. O client_id é apagado,
	 * porque mensagens de E/S do Spring trazem a URL inteira.
	 */
	static String descrever(Throwable e) {
		Throwable raiz = e;
		while (raiz.getCause() != null && raiz.getCause() != raiz) {
			raiz = raiz.getCause();
		}
		String mensagem = raiz.getMessage() == null ? "" : raiz.getMessage()
				.replaceAll("client_id=[^&\\s\"]*", "client_id=***")
				.replaceAll("\\s+", " ");
		if (mensagem.length() > 300) {
			mensagem = mensagem.substring(0, 300) + "…";
		}
		String classe = e.getClass().getSimpleName();
		return raiz == e ? classe + ": " + mensagem
				: classe + " (causa: " + raiz.getClass().getSimpleName() + ": " + mensagem + ")";
	}

	private static String vazioParaNulo(String s) {
		return s == null || s.isBlank() ? null : s;
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record RespostaJamendo(CabecalhoJamendo headers, List<ItemJamendo> results) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	/**
	 * Nada primitivo aqui nem em ItemJamendo: o Jackson 3 recusa null ou ausência num int/boolean e
	 * derruba a página inteira. O Jamendo omite results_fullcount com frequência, mesmo com fullcount=true.
	 */
	record CabecalhoJamendo(String status,
			@JsonProperty("results_fullcount") Integer resultsFullcount) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record ItemJamendo(String id, String name,
			@JsonProperty("artist_name") String artistName,
			Integer duration, String audio, String audiodownload,
			@JsonProperty("audiodownload_allowed") Boolean audiodownloadAllowed,
			String image,
			@JsonProperty("license_ccurl") String licenseCcurl,
			String releasedate,
			MusicInfo musicinfo,
			String lyrics) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record MusicInfo(TagsInfo tags, String speed, String vocalinstrumental) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record TagsInfo(List<String> genres, List<String> instruments, List<String> vartags) {
	}

}
