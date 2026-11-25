package com.projeto.musica.controller;

import static org.hamcrest.Matchers.emptyString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class AuthControllerTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    com.projeto.musica.repository.UsuarioRepository usuarios;

    private static String corpo(String nome, String username, String email, String senha) {
        return "{\"nomeExibicao\":\"" + nome + "\",\"username\":\"" + username + "\",\"email\":\"" + email
                + "\",\"senha\":\"" + senha + "\"}";
    }

    private void registrar(String nome, String username, String email, String senha) throws Exception {
        mvc.perform(post("/api/auth/registrar").contentType(MediaType.APPLICATION_JSON)
                .content(corpo(nome, username, email, senha))).andExpect(status().isCreated());
    }

    private static String basic(String login, String senha) {
        return "Basic " + Base64.getEncoder().encodeToString((login + ":" + senha).getBytes(StandardCharsets.UTF_8));
    }

    private String token(String login, String senha) throws Exception {
        String json = mvc.perform(post("/api/auth/login").header("Authorization", basic(login, senha)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.token");
    }

    @Test
    void registrarEmMinusculasERejeitaDuplicado() throws Exception {
        mvc.perform(post("/api/auth/registrar").contentType(MediaType.APPLICATION_JSON)
                        .content(corpo("  Rita  ", "RitaLee", "Rita@Exemplo.com", "senha1234")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("ritalee"))
                .andExpect(jsonPath("$.nomeExibicao").value("Rita"))
                .andExpect(jsonPath("$.id").isNumber());
        mvc.perform(post("/api/auth/registrar").contentType(MediaType.APPLICATION_JSON)
                        .content(corpo("Outra", "RITALEE", "outra@exemplo.com", "senha1234")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.campos.username").value("Este nome de usuário já está em uso."));
        mvc.perform(post("/api/auth/registrar").contentType(MediaType.APPLICATION_JSON)
                        .content(corpo("Outra", "outra", "RITA@exemplo.com", "senha1234")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.campos.email").value("Este e-mail já está cadastrado."));
    }

    @Test
    void registrarInvalidoDevolve400() throws Exception {
        mvc.perform(post("/api/auth/registrar").contentType(MediaType.APPLICATION_JSON)
                        .content(corpo("X", "a b", "nao-e-email", "curta")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.username").exists())
                .andExpect(jsonPath("$.campos.email").exists())
                .andExpect(jsonPath("$.campos.senha").exists());
    }

    @Test
    void loginDevolveTokenQueAbreEu() throws Exception {
        registrar("Ana", "ana", "ana@exemplo.com", "senha1234");
        String json = mvc.perform(post("/api/auth/login").header("Authorization", basic("ana", "senha1234")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value(not(emptyString())))
                .andExpect(jsonPath("$.expiraEm").exists())
                .andExpect(jsonPath("$.usuario.username").value("ana"))
                .andReturn().getResponse().getContentAsString();
        String token = JsonPath.read(json, "$.token");
        mvc.perform(get("/api/auth/eu").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("ana"));
    }

    @Test
    void loginComMaiusculasEPorEmail() throws Exception {
        registrar("Bia", "bia", "Bia@Exemplo.com", "senha1234");
        token("BIA", "senha1234");
        token("BIA@EXEMPLO.COM", "senha1234");
    }

    @Test
    void senhaErradaDevolve401() throws Exception {
        registrar("Caio", "caio", "caio@exemplo.com", "senha1234");
        mvc.perform(post("/api/auth/login").header("Authorization", basic("caio", "errada1234")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.mensagem").value("Usuário ou senha incorretos."))
                .andExpect(jsonPath("$.erro").value("Não autenticado"));
    }

    @Test
    void euSemTokenDevolve401Json() throws Exception {
        mvc.perform(get("/api/auth/eu"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.mensagem").value("Entre na sua conta para continuar."));
    }

    @Test
    void euComTokenDeUsuarioInexistenteDevolve401() throws Exception {
        registrar("Zed", "zed", "zed@exemplo.com", "senha1234");
        String token = token("zed", "senha1234");
        usuarios.deleteAll(usuarios.findAll().stream().filter(u -> u.getUsername().equals("zed")).toList());
        mvc.perform(get("/api/auth/eu").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.erro").value("Não autenticado"))
                .andExpect(jsonPath("$.mensagem").value("Entre na sua conta para continuar."));
    }

    @Test
    void tokenDeOutraChaveDevolve401() throws Exception {
        var outra = new SecretKeySpec("outra-chave-com-mais-de-32-caracteres!!".getBytes(StandardCharsets.UTF_8),
                "HmacSHA256");
        var encoder = new NimbusJwtEncoder(new ImmutableSecret<>(outra));
        var claims = JwtClaimsSet.builder().subject("1").issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600)).build();
        String jwt = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        mvc.perform(get("/api/auth/eu").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void buscaSemTokenNaoEPublica() throws Exception {
        mvc.perform(get("/api/musicas/busca").param("q", "x")).andExpect(status().isUnauthorized());
    }

    @Test
    void senhaAcimaDe72BytesDa400NoCampoSenha() throws Exception {
        mvc.perform(post("/api/auth/registrar").contentType(MediaType.APPLICATION_JSON)
                        .content(corpo("Dora", "dora", "dora@exemplo.com", "ç".repeat(40))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.senha")
                        .value("A senha passa do limite. Use uma senha mais curta ou com menos acentos."));
    }

    @Test
    void senhaDe72BytesExatosCadastra() throws Exception {
        registrar("Eli", "eli", "eli@exemplo.com", "ç".repeat(36));
    }

    @Test
    void loginComSenhaAcimaDe72BytesDa401() throws Exception {
        registrar("Fabi", "fabi", "fabi@exemplo.com", "senha1234");
        mvc.perform(post("/api/auth/login").header("Authorization", basic("fabi", "ç".repeat(40))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.mensagem").value("Usuário ou senha incorretos."));
    }

    @Test
    void usuarioInexistenteESenhaErradaRespondemIgual() throws Exception {
        registrar("Gil", "gil", "gil@exemplo.com", "senha1234");
        String comSenhaErrada = mvc.perform(post("/api/auth/login").header("Authorization", basic("gil", "errada1234")))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        String inexistente = mvc.perform(post("/api/auth/login").header("Authorization", basic("ninguem", "errada1234")))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertEquals(comSenhaErrada, inexistente);
    }

    @Test
    void tokenExpiradoDa401() throws Exception {
        var chave = new SecretKeySpec("segredo-de-teste-com-mais-de-32-caracteres".getBytes(StandardCharsets.UTF_8),
                "HmacSHA256");
        var encoder = new NimbusJwtEncoder(new ImmutableSecret<>(chave));
        var claims = JwtClaimsSet.builder().subject("1").issuedAt(Instant.now().minusSeconds(7200))
                .expiresAt(Instant.now().minusSeconds(3600)).build();
        String jwt = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        mvc.perform(get("/api/auth/eu").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void tokenAlgNoneDa401() throws Exception {
        var b64 = Base64.getUrlEncoder().withoutPadding();
        String cabecalho = b64.encodeToString("{\"alg\":\"none\"}".getBytes(StandardCharsets.UTF_8));
        String payload = b64.encodeToString(("{\"sub\":\"1\",\"exp\":" + (Instant.now().getEpochSecond() + 3600) + "}")
                .getBytes(StandardCharsets.UTF_8));
        mvc.perform(get("/api/auth/eu").header("Authorization", "Bearer " + cabecalho + "." + payload + "."))
                .andExpect(status().isUnauthorized());
    }
}
