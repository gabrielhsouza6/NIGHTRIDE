package com.projeto.musica.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.UsuarioRepository;
import com.projeto.musica.service.TokenService;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.TestPropertySource;

/** Limite real do multipart pelo servlet container: MockMvc não o aplica, então sobe o servidor. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestPropertySource(properties = {
        "spring.servlet.multipart.max-file-size=1KB",
        "spring.servlet.multipart.max-request-size=2KB"})
class UploadLimiteIT {

    @LocalServerPort
    int porta;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    TokenService tokens;

    @Test
    void arquivoAcimaDoLimiteDoMultipartDa413EmJson() throws Exception {
        Usuario u = new Usuario();
        u.setUsername("lim" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Lim");
        u = usuarios.save(u);

        String limite = "----limite";
        byte[] cabeca = ("--" + limite + "\r\nContent-Disposition: form-data; name=\"dados\"\r\n"
                + "Content-Type: application/json\r\n\r\n"
                + "{\"titulo\":\"X\",\"genero\":\"ROCK\",\"duracaoSegundos\":10}\r\n"
                + "--" + limite + "\r\nContent-Disposition: form-data; name=\"audio\"; filename=\"a.mp3\"\r\n"
                + "Content-Type: audio/mpeg\r\n\r\n").getBytes(StandardCharsets.UTF_8);
        byte[] arquivo = new byte[4096];
        Arrays.fill(arquivo, (byte) 1);
        byte[] cauda = ("\r\n--" + limite + "--\r\n").getBytes(StandardCharsets.UTF_8);
        byte[] corpo = new byte[cabeca.length + arquivo.length + cauda.length];
        System.arraycopy(cabeca, 0, corpo, 0, cabeca.length);
        System.arraycopy(arquivo, 0, corpo, cabeca.length, arquivo.length);
        System.arraycopy(cauda, 0, corpo, cabeca.length + arquivo.length, cauda.length);

        HttpResponse<String> r = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + porta + "/api/musicas"))
                        .header("Authorization", "Bearer " + tokens.gerar(u).token())
                        .header("Content-Type", "multipart/form-data; boundary=" + limite)
                        .POST(HttpRequest.BodyPublishers.ofByteArray(corpo)).build(),
                HttpResponse.BodyHandlers.ofString());

        assertEquals(413, r.statusCode(), r.body());
        String tipo = r.headers().firstValue("Content-Type").orElse("");
        assertTrue(tipo.startsWith("application/json"), tipo);
        assertTrue(r.body().contains("\"status\":413"), r.body());
        assertNotNull(r.body());
    }
}
