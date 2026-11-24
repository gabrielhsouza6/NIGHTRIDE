package com.projeto.musica.integracao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withResourceNotFound;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.projeto.musica.exception.ServicoExternoException;
import java.util.Optional;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class LrclibClientTest {

    private MockRestServiceServer servidor;
    private LrclibClient cliente;

    @BeforeEach
    void preparar() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://lrclib.test/api");
        servidor = MockRestServiceServer.bindTo(builder).build();
        cliente = new LrclibClient(builder.build());
    }

    @Test
    void comDuracaoUsaGetEDevolveTextoETempos() {
        servidor.expect(method(HttpMethod.GET))
                .andExpect(requestTo(Matchers.startsWith("https://lrclib.test/api/get")))
                // "&" no título vai codificado: não quebra a consulta em dois parâmetros.
                .andExpect(queryParam("track_name", "Mar%20%26%20Sal"))
                .andExpect(queryParam("artist_name", "Clara"))
                .andExpect(queryParam("duration", "181"))
                .andRespond(withSuccess("""
                        {"plainLyrics":"um\\r\\ndois","syncedLyrics":"[00:01.00] um\\n[00:02.00] dois","instrumental":false}
                        """, MediaType.APPLICATION_JSON));
        Optional<LetraLrclib> letra = cliente.buscar("Mar & Sal", "Clara", 181);
        assertThat(letra).contains(new LetraLrclib("um\ndois", "[00:01.00] um\n[00:02.00] dois"));
        servidor.verify();
    }

    @Test
    void faixaDesconhecidaEInstrumentalVoltamVazias() {
        servidor.expect(method(HttpMethod.GET)).andRespond(withResourceNotFound());
        assertThat(cliente.buscar("Nada", "Ninguém", 100)).isEmpty();
        servidor.reset();
        servidor.expect(method(HttpMethod.GET)).andRespond(withSuccess(
                "{\"plainLyrics\":null,\"syncedLyrics\":null,\"instrumental\":true}", MediaType.APPLICATION_JSON));
        assertThat(cliente.buscar("Tema", "Banda", 100)).isEmpty();
    }

    @Test
    void semDuracaoUsaSearchEPegaOPrimeiroComLetra() {
        servidor.expect(method(HttpMethod.GET))
                .andExpect(requestTo(Matchers.startsWith("https://lrclib.test/api/search")))
                .andRespond(withSuccess("""
                        [{"plainLyrics":null,"syncedLyrics":null,"instrumental":true},
                         {"plainLyrics":"verso","syncedLyrics":null,"instrumental":false}]
                        """, MediaType.APPLICATION_JSON));
        assertThat(cliente.buscar("Maré", "Clara", null)).contains(new LetraLrclib("verso", null));
    }

    @Test
    void erroDoServidorViraServicoExterno() {
        servidor.expect(method(HttpMethod.GET)).andRespond(withServerError());
        assertThatThrownBy(() -> cliente.buscar("Maré", "Clara", 100)).isInstanceOf(ServicoExternoException.class);
    }
}
