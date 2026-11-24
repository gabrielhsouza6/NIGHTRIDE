package com.projeto.musica.config;

import java.net.http.HttpClient;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpHeaders;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@RequiredArgsConstructor
public class HttpClientsConfig {

	private static final Duration TIMEOUT = Duration.ofSeconds(5);

	private final AppProperties props;

	@Bean
	HttpClient jamendoHttpClient() {
		// HTTP/1.1 de propósito. Em HTTP/2 o cliente do JDK põe todos os pedidos ao storage de áudio do
		// Jamendo numa conexão só; cada áudio que o navegador abandona no meio (pular, buscar posição, trocar
		// de música) deixa bytes não lidos que esgotam a janela de fluxo dessa conexão, e os pedidos seguintes
		// ficam parados até o timeout (502 e player "carregando" para sempre). Em HTTP/1.1 cada pedido tem a
		// sua conexão e um abandono não trava os outros.
		return HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(TIMEOUT)
				.followRedirects(HttpClient.Redirect.NORMAL).build();
	}

	/** Só para a API JSON: o readTimeout aqui é prazo da troca inteira, por isso áudio e capa não passam por ele. */
	@Bean
	RestClient jamendoRestClient(HttpClient jamendoHttpClient) {
		JdkClientHttpRequestFactory fabrica = new JdkClientHttpRequestFactory(jamendoHttpClient);
		fabrica.setReadTimeout(TIMEOUT);
		return RestClient.builder()
				.baseUrl(props.jamendo().baseUrl())
				.requestFactory(fabrica)
				.build();
	}

	/**
	 * LRCLIB (letras). Usa o mesmo HttpClient (HTTP/1.1, segue redirecionamento). O LRCLIB pede que o cliente se
	 * identifique no User-Agent; vai só o nome do app, sem dado de usuário.
	 */
	@Bean
	RestClient lrclibRestClient(HttpClient jamendoHttpClient,
			@Value("${app.lrclib.base-url:https://lrclib.net/api}") String baseUrl) {
		JdkClientHttpRequestFactory fabrica = new JdkClientHttpRequestFactory(jamendoHttpClient);
		fabrica.setReadTimeout(TIMEOUT);
		return RestClient.builder()
				.baseUrl(baseUrl)
				.requestFactory(fabrica)
				.defaultHeader(HttpHeaders.USER_AGENT, "NIGHTRIDE/1.0 (projeto academico)")
				.build();
	}

}
