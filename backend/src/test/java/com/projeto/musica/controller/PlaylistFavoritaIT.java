package com.projeto.musica.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.UsuarioRepository;
import com.projeto.musica.service.TokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class PlaylistFavoritaIT {

    @Autowired
    MockMvc mvc;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    TokenService tokens;
    @MockitoBean
    JamendoClient jamendoClient;

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setUsername("pf" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Pf");
        return usuarios.save(u);
    }

    private String bearer(Usuario u) {
        return "Bearer " + tokens.gerar(u).token();
    }

    private long criar(Usuario u, boolean publica) throws Exception {
        String corpo = mvc.perform(post("/api/playlists").header("Authorization", bearer(u))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nome\":\"Lista\",\"publica\":" + publica + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(corpo, "$.id")).longValue();
    }

    private void favoritar(Usuario u, long id) throws Exception {
        mvc.perform(put("/api/playlists/" + id + "/favorita").header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
    }

    private void tornar(Usuario dono, long id, boolean publica) throws Exception {
        mvc.perform(put("/api/playlists/" + id).header("Authorization", bearer(dono))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nome\":\"Lista\",\"publica\":" + publica + "}"))
                .andExpect(status().isOk());
    }

    @Test
    void favoritarPlaylistPublicaDeOutroDa204EApareceEmFavoritas() throws Exception {
        Usuario dono = usuario();
        Usuario outro = usuario();
        long id = criar(dono, true);
        favoritar(outro, id);
        favoritar(outro, id);
        mvc.perform(get("/api/playlists/favoritas").header("Authorization", bearer(outro)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(id))
                .andExpect(jsonPath("$[0].donoUsername").value(dono.getUsername()));
    }

    @Test
    void favoritarPropriaDa400() throws Exception {
        Usuario dono = usuario();
        long id = criar(dono, true);
        mvc.perform(put("/api/playlists/" + id + "/favorita").header("Authorization", bearer(dono)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.mensagem").value("Você não pode favoritar a própria playlist."));
    }

    @Test
    void favoritarPrivadaDeOutroDa404() throws Exception {
        long id = criar(usuario(), false);
        mvc.perform(put("/api/playlists/" + id + "/favorita").header("Authorization", bearer(usuario())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.mensagem").value("Playlist não encontrada."));
    }

    @Test
    void favoritarInexistenteDa404() throws Exception {
        mvc.perform(put("/api/playlists/999999999/favorita").header("Authorization", bearer(usuario())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.mensagem").value("Playlist não encontrada."));
    }

    @Test
    void desfavoritarRemoveDeFavoritas() throws Exception {
        Usuario outro = usuario();
        long id = criar(usuario(), true);
        favoritar(outro, id);
        mvc.perform(delete("/api/playlists/" + id + "/favorita").header("Authorization", bearer(outro)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/playlists/favoritas").header("Authorization", bearer(outro)))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void desfavoritarInexistenteDa204() throws Exception {
        mvc.perform(delete("/api/playlists/999999999/favorita").header("Authorization", bearer(usuario())))
                .andExpect(status().isNoContent());
    }

    @Test
    void favoritaQueFicouPrivadaSomeEVolta() throws Exception {
        Usuario dono = usuario();
        Usuario outro = usuario();
        long id = criar(dono, true);
        favoritar(outro, id);
        tornar(dono, id, false);
        mvc.perform(get("/api/playlists/favoritas").header("Authorization", bearer(outro)))
                .andExpect(jsonPath("$.length()").value(0));
        tornar(dono, id, true);
        mvc.perform(get("/api/playlists/favoritas").header("Authorization", bearer(outro)))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(id));
    }

    @Test
    void apagarPlaylistFavoritadaPorOutroFunciona() throws Exception {
        Usuario dono = usuario();
        Usuario outro = usuario();
        long id = criar(dono, true);
        favoritar(outro, id);
        mvc.perform(delete("/api/playlists/" + id).header("Authorization", bearer(dono)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/playlists/favoritas").header("Authorization", bearer(outro)))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void detalheTrazFavorita() throws Exception {
        Usuario dono = usuario();
        Usuario outro = usuario();
        long id = criar(dono, true);
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(dono)))
                .andExpect(jsonPath("$.favorita").doesNotExist());
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(outro)))
                .andExpect(jsonPath("$.favorita").value(false));
        favoritar(outro, id);
        mvc.perform(get("/api/playlists/" + id).header("Authorization", bearer(outro)))
                .andExpect(jsonPath("$.favorita").value(true));
    }

    @Test
    void favoritasSemTokenDa401() throws Exception {
        mvc.perform(get("/api/playlists/favoritas")).andExpect(status().isUnauthorized());
    }
}
