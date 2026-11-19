package com.projeto.musica.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.UsuarioRepository;
import com.projeto.musica.service.TokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class MusicaControllerTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    TokenService tokens;

    private String token() {
        Usuario u = new Usuario();
        u.setUsername("busca" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Busca");
        u = usuarios.save(u);
        return tokens.gerar(u).token();
    }

    @Test
    void termoDeUmaLetraDa400() throws Exception {
        mvc.perform(get("/api/musicas/busca").param("q", "a").header("Authorization", "Bearer " + token()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.mensagem").value("Digite pelo menos 2 letras."));
    }

    @Test
    void generoInvalidoDa400() throws Exception {
        mvc.perform(get("/api/musicas/busca").param("genero", "XYZ").header("Authorization", "Bearer " + token()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void ordemInvalidaDa400() throws Exception {
        mvc.perform(get("/api/musicas/busca").param("q", "mar").param("ordem", "ALEATORIA")
                        .header("Authorization", "Bearer " + token()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listaGenerosEInstrumentos() throws Exception {
        String t = "Bearer " + token();
        mvc.perform(get("/api/generos").header("Authorization", t))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].valor").value("POP"))
                .andExpect(jsonPath("$[0].rotulo").value("Pop"));
        mvc.perform(get("/api/instrumentos").header("Authorization", t))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].valor").value("VIOLAO"))
                .andExpect(jsonPath("$[0].rotulo").value("Violão"));
    }
}
