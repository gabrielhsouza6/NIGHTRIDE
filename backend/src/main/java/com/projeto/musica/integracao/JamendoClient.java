package com.projeto.musica.integracao;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.model.Genero;
import java.net.URI;
import java.io.IOException;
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

	private final RestClient restClient;
	private final AppProperties props;

	public JamendoClient(RestClient jamendoRestClient, AppProperties props) {
		this.restClient = jamendoRestClient;
		this.props = props;
	}

	public PaginaJamendo buscar(String termo, Genero genero, int pagina) {
		int offset = pagina * LIMITE;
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
						return b.build(vars);
					})
					.retrieve()
					.body(RespostaJamendo.class);
		} catch (RestClientResponseException e) {
			log.warn("Jamendo /tracks/ falhou: HTTP {}", e.getStatusCode().value());
			throw new ServicoExternoException(MSG_FALHA);
		} catch (RuntimeException e) {
			log.warn("Jamendo /tracks/ falhou: {}", e.getClass().getSimpleName());
			throw new ServicoExternoException(MSG_FALHA);
		}
		if (resposta == null || resposta.headers() == null
				|| !"success".equalsIgnoreCase(resposta.headers().status())) {
			log.warn("Jamendo /tracks/ respondeu com status de falha no JSON");
			throw new ServicoExternoException(MSG_FALHA);
		}
		List<ItemJamendo> itens = resposta.results() == null ? List.of() : resposta.results();
		List<FaixaJamendo> faixas = itens.stream().map(JamendoClient::paraFaixa).toList();
		boolean temMais = resposta.headers().resultsFullcount() > offset + faixas.size();
		return new PaginaJamendo(faixas, temMais);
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
							log.warn("Jamendo abrir falhou: {}", e.getClass().getSimpleName());
							throw new ServicoExternoException(MSG_FALHA);
						}
					}, false);
		} catch (ServicoExternoException e) {
			throw e;
		} catch (RuntimeException e) {
			log.warn("Jamendo abrir falhou: {}", e.getClass().getSimpleName());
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
				i.duration(),
				vazioParaNulo(i.audio()),
				vazioParaNulo(i.audiodownload()),
				i.audiodownloadAllowed(),
				vazioParaNulo(i.image()),
				vazioParaNulo(i.licenseCcurl()),
				Genero.daTagJamendo(generos));
	}

	private static String vazioParaNulo(String s) {
		return s == null || s.isBlank() ? null : s;
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record RespostaJamendo(CabecalhoJamendo headers, List<ItemJamendo> results) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record CabecalhoJamendo(String status,
			@JsonProperty("results_fullcount") int resultsFullcount) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record ItemJamendo(String id, String name,
			@JsonProperty("artist_name") String artistName,
			int duration, String audio, String audiodownload,
			@JsonProperty("audiodownload_allowed") boolean audiodownloadAllowed,
			String image,
			@JsonProperty("license_ccurl") String licenseCcurl,
			MusicInfo musicinfo) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record MusicInfo(TagsInfo tags) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record TagsInfo(List<String> genres) {
	}

}
