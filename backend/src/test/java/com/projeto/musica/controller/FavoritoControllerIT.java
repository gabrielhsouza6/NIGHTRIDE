package com.projeto.musica.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.PaginaJamendo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.UsuarioRepository;
import com.projeto.musica.service.TokenService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class FavoritoControllerIT {

    @Autowired
    MockMvc mvc;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    MusicaRepository musicas;
    @Autowired
    TokenService tokens;
    @MockitoBean
    JamendoClient jamendoClient;

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setUsername("fav" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Fav");
        return usuarios.save(u);
    }

    private Musica musica(String titulo) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setTitulo(titulo);
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        return musicas.save(m);
    }

    private String bearer(Usuario u) {
        return "Bearer " + tokens.gerar(u).token();
    }

    @Test
    void favoritarDuasVezesDa204EMantemUmaEntrada() throws Exception {
        Usuario u = usuario();
        Musica a = musica("A");
        mvc.perform(put("/api/favoritos/" + a.getId()).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
        mvc.perform(put("/api/favoritos/" + a.getId()).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/favoritos").header("Authorization", bearer(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItens").value(1));
    }

    @Test
    void desfavoritarMusicaNaoFavoritadaDa204() throws Exception {
        Usuario u = usuario();
        Musica a = musica("A");
        mvc.perform(delete("/api/favoritos/" + a.getId()).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
    }

    @Test
    void desfavoritarIdInexistenteDa204() throws Exception {
        Usuario u = usuario();
        mvc.perform(delete("/api/favoritos/999999999").header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
    }

    @Test
    void paginaDeFavoritasRespeitaLimite() throws Exception {
        Usuario u = usuario();
        for (int i = 0; i < 21; i++) {
            mvc.perform(put("/api/favoritos/" + musica("F" + i).getId()).header("Authorization", bearer(u)))
                    .andExpect(status().isNoContent());
        }
        mvc.perform(get("/api/favoritos").header("Authorization", bearer(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conteudo.length()").value(20))
                .andExpect(jsonPath("$.pagina").value(0))
                .andExpect(jsonPath("$.totalPaginas").value(2))
                .andExpect(jsonPath("$.totalItens").value(21));
        mvc.perform(get("/api/favoritos").param("page", "1").header("Authorization", bearer(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conteudo.length()").value(1))
                .andExpect(jsonPath("$.pagina").value(1))
                .andExpect(jsonPath("$.totalItens").value(21));
    }

    @Test
    void desfavoritarRemoveDaLista() throws Exception {
        Usuario u = usuario();
        Musica a = musica("A");
        mvc.perform(put("/api/favoritos/" + a.getId()).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
        mvc.perform(delete("/api/favoritos/" + a.getId()).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/favoritos").header("Authorization", bearer(u)))
                .andExpect(jsonPath("$.totalItens").value(0));
    }

    @Test
    void favoritarMusicaInexistenteDa404() throws Exception {
        Usuario u = usuario();
        mvc.perform(put("/api/favoritos/999999").header("Authorization", bearer(u)))
                .andExpect(status().isNotFound());
    }

    @Test
    void favoritarSemTokenDa401() throws Exception {
        Musica a = musica("A");
        mvc.perform(put("/api/favoritos/" + a.getId())).andExpect(status().isUnauthorized());
    }

    @Test
    void favoritarAEDepoisBListaBPrimeiro() throws Exception {
        Usuario u = usuario();
        Musica a = musica("A");
        Musica b = musica("B");
        mvc.perform(put("/api/favoritos/" + a.getId()).header("Authorization", bearer(u)));
        mvc.perform(put("/api/favoritos/" + b.getId()).header("Authorization", bearer(u)));
        mvc.perform(get("/api/favoritos").header("Authorization", bearer(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conteudo[0].id").value(b.getId()))
                .andExpect(jsonPath("$.conteudo[0].favorita").value(true))
                .andExpect(jsonPath("$.conteudo[1].id").value(a.getId()))
                .andExpect(jsonPath("$.conteudo[1].favorita").value(true));
    }

    @Test
    void favoritasDeOutroUsuarioNaoAparecem() throws Exception {
        Usuario dona = usuario();
        Usuario outra = usuario();
        Musica a = musica("A");
        mvc.perform(put("/api/favoritos/" + a.getId()).header("Authorization", bearer(dona)));
        mvc.perform(get("/api/favoritos").header("Authorization", bearer(outra)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItens").value(0));
    }

    @Test
    void buscaTrazFavoritaMarcada() throws Exception {
        when(jamendoClient.buscar(any(), any(), any(), anyInt())).thenReturn(new PaginaJamendo(List.of(), false));
        Usuario u = usuario();
        String titulo = "favbusca" + System.nanoTime();
        Musica a = musica(titulo);
        mvc.perform(put("/api/favoritos/" + a.getId()).header("Authorization", bearer(u)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/musicas/busca").param("q", titulo).header("Authorization", bearer(u)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itens[0].id").value(a.getId()))
                .andExpect(jsonPath("$.itens[0].favorita").value(true));
    }
}
