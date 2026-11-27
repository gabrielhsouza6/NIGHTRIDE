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
import com.projeto.musica.model.OrdemBusca;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

class JamendoClientTest {

	private MockRestServiceServer servidor;
	private JamendoClient cliente;

	@BeforeEach
	void preparar() {
		RestClient.Builder builder = RestClient.builder().baseUrl("https://api.jamendo.test/v3.0");
		servidor = MockRestServiceServer.bindTo(builder).build();
		AppProperties props = new AppProperties(null,
				new AppProperties.Jamendo("cid", "https://api.jamendo.test/v3.0"), null, null, null);
		cliente = new JamendoClient(builder.build(), HttpClient.newHttpClient(), props);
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
				.andExpect(queryParam("order", "popularity_total"))
				.andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("tags="))
				.andRespond(withSuccess(json("busca.json"), MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar("mar", null, OrdemBusca.MAIS_TOCADAS, 0);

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
		assertThat(a.lancadaEm()).isEqualTo(LocalDate.of(2012, 7, 4));
		FaixaJamendo b = pagina.faixas().get(1);
		assertThat(b.lancadaEm()).isNull();
		assertThat(b.capaUrl()).isNull();
		assertThat(b.genero()).isEqualTo(Genero.OUTRO);
		assertThat(b.licencaUrl()).isNull();
		assertThat(b.downloadUrl()).isNull();
		assertThat(b.downloadPermitido()).isFalse();
		servidor.verify();
	}

	@Test
	void buscaPorGeneroUsaTagEOffsetLivre() throws IOException {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andExpect(queryParam("tags", "jazz"))
				.andExpect(queryParam("offset", "37"))
				.andExpect(queryParam("order", "name"))
				.andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("search="))
				.andRespond(withSuccess(json("busca.json"), MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar(null, Genero.JAZZ, OrdemBusca.NOME, 37);

		assertThat(pagina.faixas()).hasSize(2);
		assertThat(pagina.temMais()).isTrue();
		servidor.verify();
	}

	@Test
	void buscaPorGeneroClassificaPeloGeneroPedidoQuandoAFaixaTemVarios() {
		String corpo = """
				{"headers":{"status":"success","code":0,"results_count":2,"results_fullcount":2},
				 "results":[
				  {"id":"1","name":"A","artist_name":"X","musicinfo":{"tags":{"genres":["pop","country","rock"]}}},
				  {"id":"2","name":"B","artist_name":"Y","musicinfo":{"tags":{"genres":["jazz"]}}}]}
				""";
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andExpect(queryParam("tags", "rock"))
				.andRespond(withSuccess(corpo, MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar(null, Genero.ROCK, OrdemBusca.NOME, 0);

		assertThat(pagina.faixas()).extracting(FaixaJamendo::genero).containsExactly(Genero.ROCK, Genero.JAZZ);
	}

	@Test
	void abrirRepassaRangeECabecalhosEDeixaOCorpoAberto() throws IOException {
		HttpServer local = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		local.createContext("/a.mp3", troca -> {
			byte[] dados = "0123456789".getBytes(StandardCharsets.US_ASCII);
			String range = troca.getRequestHeaders().getFirst("Range");
			troca.getResponseHeaders().add("Content-Type", "audio/mpeg");
			troca.getResponseHeaders().add("Content-Range", "bytes=0-9".equals(range) ? "bytes 0-9/100" : "?");
			troca.getResponseHeaders().add("X-Outro", "nao-repassa");
			troca.sendResponseHeaders(206, dados.length);
			troca.getResponseBody().write(dados);
			troca.close();
		});
		local.start();
		try {
			String url = "http://127.0.0.1:" + local.getAddress().getPort() + "/a.mp3";
			StreamExterno s = cliente.abrir(url, "bytes=0-9");
			try (InputStream corpo = s.corpo()) {
				assertThat(s.status()).isEqualTo(206);
				assertThat(s.cabecalhos().getFirst("Content-Type")).isEqualTo("audio/mpeg");
				assertThat(s.cabecalhos().getFirst("Content-Range")).isEqualTo("bytes 0-9/100");
				assertThat(s.cabecalhos().containsHeader("X-Outro")).isFalse();
				assertThat(new String(corpo.readAllBytes(), StandardCharsets.US_ASCII)).isEqualTo("0123456789");
			}
		} finally {
			local.stop(0);
		}
	}

	@Test
	void abrirComStatusDeErroViraServicoExterno() throws IOException {
		HttpServer local = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		local.createContext("/sumiu.mp3", troca -> {
			troca.sendResponseHeaders(404, -1);
			troca.close();
		});
		local.start();
		try {
			String url = "http://127.0.0.1:" + local.getAddress().getPort() + "/sumiu.mp3";
			assertThatThrownBy(() -> cliente.abrir(url, null)).isInstanceOf(ServicoExternoException.class);
		} finally {
			local.stop(0);
		}
	}

	@Test
	void relevanciaNaoMandaOrderEUsaAOrdemPadraoDoJamendo() throws IOException {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("order="))
				.andRespond(withSuccess(json("busca.json"), MediaType.APPLICATION_JSON));

		assertThat(cliente.buscar("mar", null, OrdemBusca.RELEVANCIA, 0).faixas()).hasSize(2);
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

		assertThat(cliente.buscar("rock & roll+{x}", null, OrdemBusca.MAIS_TOCADAS, 0).faixas()).hasSize(2);
		servidor.verify();
	}

	@Test
	void respostaFailedViraServicoExterno() throws IOException {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess(json("falha.json"), MediaType.APPLICATION_JSON));

		assertThatThrownBy(() -> cliente.buscar("x", null, OrdemBusca.MAIS_TOCADAS, 0))
				.isInstanceOf(ServicoExternoException.class)
				.hasMessage("O Jamendo não respondeu.");
	}

	@Test
	void status500ViraServicoExterno() {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET)).andRespond(withServerError());

		assertThatThrownBy(() -> cliente.buscar("x", null, OrdemBusca.MAIS_TOCADAS, 0))
				.isInstanceOf(ServicoExternoException.class);
	}

	@Test
	void ultimaPaginaTemTemMaisFalse() throws IOException {
		// busca.json traz 2 faixas; fullcount 2 com offset 0 => offset + itens == fullcount.
		String ultima = json("busca.json").replace("\"results_fullcount\":45", "\"results_fullcount\":2");
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess(ultima, MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar("mar", null, OrdemBusca.MAIS_TOCADAS, 0);

		assertThat(pagina.faixas()).hasSize(2);
		assertThat(pagina.temMais()).isFalse();
		servidor.verify();
	}

	@Test
	void timeoutViraServicoExterno() {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET)).andRespond(request -> {
			throw new ResourceAccessException("timeout", new SocketTimeoutException("Read timed out"));
		});

		assertThatThrownBy(() -> cliente.buscar("x", null, OrdemBusca.MAIS_TOCADAS, 0))
				.isInstanceOf(ServicoExternoException.class);
	}

	private static final String VAZIO_SEM_CONTAGEM =
			"{\"headers\":{\"status\":\"success\",\"code\":0,\"results_count\":0},\"results\":[]}";

	@Test
	void respostaSemResultsFullcountNaoQuebraEUsaPaginaCheiaParaTemMais() throws IOException {
		String semContagem = json("busca.json").replace("\"results_fullcount\":45", "\"results_count\":2");
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess(semContagem, MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar("mar", null, OrdemBusca.MAIS_TOCADAS, 0);

		assertThat(pagina.faixas()).hasSize(2);
		// 2 de 20: página incompleta, então não há mais.
		assertThat(pagina.temMais()).isFalse();
		servidor.verify();
	}

	@Test
	void vazioSemContagemTentaDeNovoEFicaComAPaginaQueVeio() throws IOException {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess(VAZIO_SEM_CONTAGEM, MediaType.APPLICATION_JSON));
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess(json("busca.json"), MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar("amor", null, OrdemBusca.MAIS_TOCADAS, 0);

		assertThat(pagina.faixas()).hasSize(2);
		assertThat(pagina.temMais()).isTrue();
		servidor.verify();
	}

	@Test
	void vazioSemContagemTresVezesDevolveVazioSemErro() {
		servidor.expect(ExpectedCount.times(3), method(HttpMethod.GET))
				.andRespond(withSuccess(VAZIO_SEM_CONTAGEM, MediaType.APPLICATION_JSON));

		PaginaJamendo pagina = cliente.buscar("qxzvjwkpq", null, OrdemBusca.MAIS_TOCADAS, 0);

		assertThat(pagina.faixas()).isEmpty();
		assertThat(pagina.temMais()).isFalse();
		servidor.verify();
	}

	@Test
	void vazioComContagemZeroNaoRepete() {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess("{\"headers\":{\"status\":\"success\",\"results_fullcount\":0},\"results\":[]}",
						MediaType.APPLICATION_JSON));

		assertThat(cliente.buscar("qxzvjwkpq", null, OrdemBusca.MAIS_TOCADAS, 0).faixas()).isEmpty();
		servidor.verify();
	}

	@Test
	void duracaoEDownloadNulosNaFaixaNaoDerrubamAPagina() {
		String corpo = "{\"headers\":{\"status\":\"success\",\"results_fullcount\":1},\"results\":[{\"id\":\"9\","
				+ "\"name\":\"Sem dados\",\"artist_name\":\"X\",\"duration\":null,\"audiodownload_allowed\":null}]}";
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess(corpo, MediaType.APPLICATION_JSON));

		FaixaJamendo f = cliente.buscar("x", null, OrdemBusca.MAIS_TOCADAS, 0).faixas().get(0);

		assertThat(f.duracaoSegundos()).isZero();
		assertThat(f.downloadPermitido()).isFalse();
		servidor.verify();
	}

	@Test
	void paginaHtmlNoLugarDoJsonViraServicoExterno() {
		// O que um proxy ou VPN devolve quando corta a conexão: 200 com HTML.
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andRespond(withSuccess("<html><body>bloqueado</body></html>", MediaType.TEXT_HTML));

		assertThatThrownBy(() -> cliente.buscar("x", null, OrdemBusca.MAIS_TOCADAS, 0))
				.isInstanceOf(ServicoExternoException.class);
	}

	@Test
	void descreverMostraACausaRaizESemOClientId() {
		Exception e = new org.springframework.web.client.RestClientException(
				"Error while extracting response for https://api.jamendo.com/v3.0/tracks/?client_id=segredo123&q=x",
				new java.io.UncheckedIOException(new java.net.http.HttpTimeoutException("request timed out")));

		String texto = JamendoClient.descrever(e);

		assertThat(texto).isEqualTo("RestClientException (causa: HttpTimeoutException: request timed out)");
		assertThat(JamendoClient.descrever(new IllegalStateException("GET ?client_id=segredo123&x=1")))
				.isEqualTo("IllegalStateException: GET ?client_id=***&x=1");
	}

	@Test
	void letraDaFaixaPedeLyricsENormalizaQuebras() {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET))
				.andExpect(requestTo(Matchers.startsWith("https://api.jamendo.test/v3.0/tracks/")))
				.andExpect(queryParam("id", "1234"))
				.andExpect(queryParam("include", "lyrics"))
				.andRespond(withSuccess("""
						{"headers":{"status":"success"},"results":[{"id":"1234","lyrics":"um\\r\\ndois\\r\\n"}]}
						""", MediaType.APPLICATION_JSON));
		assertThat(cliente.letra("1234")).isEqualTo("um\ndois");
		servidor.verify();
	}

	@Test
	void faixaSemLetraNoJamendoDevolveNulo() {
		servidor.expect(ExpectedCount.once(), method(HttpMethod.GET)).andRespond(withSuccess(
				"{\"headers\":{\"status\":\"success\"},\"results\":[{\"id\":\"1234\",\"lyrics\":\"\"}]}",
				MediaType.APPLICATION_JSON));
		assertThat(cliente.letra("1234")).isNull();
	}

}
