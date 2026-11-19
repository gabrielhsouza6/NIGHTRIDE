package com.projeto.musica.integracao;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.OrdemBusca;
import java.net.URI;
import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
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

	private final RestClient restClient;
	private final AppProperties props;

	public JamendoClient(RestClient jamendoRestClient, AppProperties props) {
		this.restClient = jamendoRestClient;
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
		List<FaixaJamendo> faixas = itens.stream().map(JamendoClient::paraFaixa).toList();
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

	/** Abre a URL absoluta sem fechar o corpo; quem chama fecha o {@code corpo}. */
	public StreamExterno abrir(String url, String range) {
		try {
			return restClient.get()
					.uri(URI.create(url))
					.headers(h -> {
						if (range != null) {
							h.set(HttpHeaders.RANGE, range);
						}
					})
					.exchange((req, res) -> {
						try {
							if (!res.getStatusCode().is2xxSuccessful()) {
								log.warn("Jamendo abrir falhou: HTTP {} em {}", res.getStatusCode().value(),
										req.getURI().getPath());
								throw new ServicoExternoException(MSG_FALHA);
							}
							HttpHeaders origem = res.getHeaders();
							HttpHeaders filtrados = new HttpHeaders();
							for (String nome : List.of(HttpHeaders.CONTENT_TYPE, HttpHeaders.CONTENT_LENGTH,
									HttpHeaders.CONTENT_RANGE, HttpHeaders.ACCEPT_RANGES)) {
								List<String> valores = origem.get(nome);
								if (valores != null) {
									filtrados.addAll(nome, valores);
								}
							}
							return new StreamExterno(res.getStatusCode().value(), filtrados, res.getBody());
						} catch (RuntimeException | IOException e) {
							res.close();
							if (e instanceof ServicoExternoException s) {
								throw s;
							}
							log.warn("Jamendo abrir falhou: {}", descrever(e));
							throw new ServicoExternoException(MSG_FALHA);
						}
					}, false);
		} catch (ServicoExternoException e) {
			throw e;
		} catch (RuntimeException e) {
			log.warn("Jamendo abrir falhou: {}", descrever(e));
			throw new ServicoExternoException(MSG_FALHA);
		}
	}

	private static FaixaJamendo paraFaixa(ItemJamendo i) {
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
				Genero.daTagJamendo(generos),
				data(i.releasedate()));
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
			MusicInfo musicinfo) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record MusicInfo(TagsInfo tags) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record TagsInfo(List<String> genres) {
	}

}
