package com.projeto.musica.integracao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.projeto.musica.config.AppProperties;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.model.Genero;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class JamendoClientTest {

	private MockRestServiceServer servidor;
	private JamendoClient cliente;

	@BeforeEach
	void preparar() {
		RestClient.Builder builder = RestClient.builder().baseUrl("https://api.jamendo.test/v3.0");
		servidor = MockRestServiceServer.bindTo(builder).build();
		AppProperties props = new AppProperties(null,
				new AppProperties.Jamendo("cid", "https://api.jamendo.test/v3.0"), null, null);
		cliente = new JamendoClient(builder.build(), props);
	}

	private static String json(String nome) throws IOException {
		return new ClassPathResource("jamendo/" + nome).getContentAsString(StandardCharsets.UTF_8);
	}

	@Test
	void buscaMapeiaFaixasCompletaEIncompleta() throws IOException {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andExpect(requestTo(Matchers.startsWith("https://api.jamendo.test/v3.0/tracks/")))
				.andExpect(queryParam("client_id", "cid"))
				.andExpect(queryParam("format", "json"))
				.andExpect(queryParam("search", "mar"))
				.andExpect(queryParam("offset", "0"))
				.andExpect(queryParam("limit", "20"))
				.andExpect(queryParam("include", "musicinfo"))
				.andExpect(queryParam("audioformat", "mp32"))
				.andExpect(queryParam("fullcount", "true"))
				.andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("tags="))
				.andRespond(withSuccess(json("busca.json"), MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar("mar", null, 0);

		assertThat(pagina.faixas()).hasSize(2);
		assertThat(pagina.temMais()).isTrue();
		FaixaJamendo a = pagina.faixas().get(0);
		assertThat(a.idExterno()).isEqualTo("123");
		assertThat(a.titulo()).isEqualTo("Mar Aberto");
		assertThat(a.artista()).isEqualTo("Banda Azul");
		assertThat(a.duracaoSegundos()).isEqualTo(215);
		assertThat(a.genero()).isEqualTo(Genero.ROCK);
		assertThat(a.downloadPermitido()).isTrue();
		assertThat(a.capaUrl()).isEqualTo("https://img.example/123.jpg");
		assertThat(a.licencaUrl()).isEqualTo("https://creativecommons.org/licenses/by-nc-sa/3.0/");
		FaixaJamendo b = pagina.faixas().get(1);
		assertThat(b.capaUrl()).isNull();
		assertThat(b.genero()).isEqualTo(Genero.OUTRO);
		assertThat(b.licencaUrl()).isNull();
		assertThat(b.downloadUrl()).isNull();
		assertThat(b.downloadPermitido()).isFalse();
		servidor.verify();
	}

	@Test
	void buscaPorGeneroUsaTagEOffsetDaPagina() throws IOException {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andExpect(queryParam("tags", "jazz"))
				.andExpect(queryParam("offset", "40"))
				.andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("search="))
				.andRespond(withSuccess(json("busca.json"), MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar(null, Genero.JAZZ, 2);

		assertThat(pagina.faixas()).hasSize(2);
		assertThat(pagina.temMais()).isTrue();
		servidor.verify();
	}

	@Test
	void termoDoUsuarioNaoEhTratadoComoTemplateNemPerdeCaracteres() throws IOException {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andExpect(request -> {
					String bruto = request.getURI().getRawQuery();
					assertThat(bruto).contains("search=rock%20%26%20roll%2B%7Bx%7D");
					assertThat(request.getURI().getQuery()).contains("search=rock & roll+{x}");
				})
				.andRespond(withSuccess(json("busca.json"), MediaType.APPLICATION_JSON));

		assertThat(cliente.buscar("rock & roll+{x}", null, 0).faixas()).hasSize(2);
		servidor.verify();
	}

	@Test
	void respostaFailedViraServicoExterno() throws IOException {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess(json("falha.json"), MediaType.APPLICATION_JSON));

		assertThatThrownBy(() -> cliente.buscar("x", null, 0))
				.isInstanceOf(ServicoExternoException.class)
				.hasMessage("O Jamendo não respondeu.");
	}

	@Test
	void status500ViraServicoExterno() {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET)).andRespond(withServerError());

		assertThatThrownBy(() -> cliente.buscar("x", null, 0))
				.isInstanceOf(ServicoExternoException.class);
	}

}
