package com.projeto.musica.config;

import java.net.http.HttpClient;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@RequiredArgsConstructor
public class HttpClientsConfig {

	private static final Duration TIMEOUT = Duration.ofSeconds(5);

	private final AppProperties props;

	@Bean
	RestClient jamendoRestClient() {
		HttpClient http = HttpClient.newBuilder().connectTimeout(TIMEOUT)
				.followRedirects(HttpClient.Redirect.NORMAL).build();
		JdkClientHttpRequestFactory fabrica = new JdkClientHttpRequestFactory(http);
		fabrica.setReadTimeout(TIMEOUT);
		return RestClient.builder()
				.baseUrl(props.jamendo().baseUrl())
				.requestFactory(fabrica)
				.build();
	}

}
