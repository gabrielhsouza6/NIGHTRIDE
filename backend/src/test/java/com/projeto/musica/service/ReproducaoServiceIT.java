package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.Pagina;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Reproducao;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import com.projeto.musica.repository.UsuarioRepository;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class ReproducaoServiceIT {

    @Autowired
    MockMvc mvc;
    @Autowired
    ReproducaoService servico;
    @Autowired
    ReproducaoRepository reproducoes;
    @Autowired
    MusicaRepository musicas;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    FavoritoRepository favoritos;
    @Autowired
    TokenService tokens;

    @BeforeEach
    void limpar() {
        favoritos.deleteAll();
        reproducoes.deleteAll();
    }

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setUsername("rep" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Rep");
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

    @Test
    void registrarSemTokenDa401() throws Exception {
        Musica m = musica("A");
        mvc.perform(post("/api/musicas/" + m.getId() + "/reproducoes")).andExpect(status().isUnauthorized());
    }

    @Test
    void registrarComTokenCria201EUmaReproducao() throws Exception {
        Usuario u = usuario();
        Musica m = musica("A");
        mvc.perform(post("/api/musicas/" + m.getId() + "/reproducoes")
                        .header("Authorization", "Bearer " + tokens.gerar(u).token()))
                .andExpect(status().isCreated());
        assertEquals(1, reproducoes.count());
    }

    @Test
    void registrarMusicaInexistenteDa404() throws Exception {
        Usuario u = usuario();
        mvc.perform(post("/api/musicas/999999/reproducoes")
                        .header("Authorization", "Bearer " + tokens.gerar(u).token()))
                .andExpect(status().isNotFound());
    }

    @Test
    void registrarDevolveIdEComecaIncompleta() throws Exception {
        Usuario u = usuario();
        Musica m = musica("A");
        mvc.perform(post("/api/musicas/" + m.getId() + "/reproducoes")
                        .header("Authorization", "Bearer " + tokens.gerar(u).token()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber());
        assertFalse(reproducoes.findAll().get(0).isCompleta());
    }

    @Test
    void marcarCompletaDa204EMarca() throws Exception {
        Usuario u = usuario();
        Musica m = musica("A");
        Long id = servico.registrar(u.getId(), m.getId());
        for (int i = 0; i < 2; i++) {
            mvc.perform(put("/api/reproducoes/" + id + "/completa")
                            .header("Authorization", "Bearer " + tokens.gerar(u).token()))
                    .andExpect(status().isNoContent());
        }
        assertTrue(reproducoes.findById(id).orElseThrow().isCompleta());
    }

    @Test
    void marcarCompletaDeOutroUsuarioDa404() throws Exception {
        Usuario dono = usuario();
        Usuario outro = usuario();
        Musica m = musica("A");
        Long id = servico.registrar(dono.getId(), m.getId());
        mvc.perform(put("/api/reproducoes/" + id + "/completa")
                        .header("Authorization", "Bearer " + tokens.gerar(outro).token()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.mensagem").value("Reprodução não encontrada."));
        assertFalse(reproducoes.findById(id).orElseThrow().isCompleta());
    }

    @Test
    void marcarCompletaSemTokenDa401() throws Exception {
        mvc.perform(put("/api/reproducoes/1/completa")).andExpect(status().isUnauthorized());
    }

    private void tocar(Usuario u, Musica m, Instant quando) {
        Reproducao r = new Reproducao();
        r.setUsuario(u);
        r.setMusica(m);
        r.setTocadaEm(quando);
        reproducoes.save(r);
    }

    @Test
    void historicoSemTokenDa401() throws Exception {
        mvc.perform(get("/api/historico")).andExpect(status().isUnauthorized());
    }

    @Test
    void historicoTemUmaEntradaPorMusicaPelaMaisRecente() throws Exception {
        Usuario u = usuario();
        Musica a = musica("A");
        Musica b = musica("B");
        Instant base = Instant.parse("2026-01-01T00:00:00Z");
        tocar(u, a, base);
        tocar(u, b, base.plusSeconds(1));
        tocar(u, a, base.plusSeconds(2));
        Pagina<MusicaResumo> h = servico.historico(u.getId(), 0);
        assertEquals(List.of(a.getId(), b.getId()), h.conteudo().stream().map(MusicaResumo::id).toList());
        assertEquals(2, h.totalItens());

        mvc.perform(get("/api/historico").header("Authorization", "Bearer " + tokens.gerar(u).token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conteudo[0].id").value(a.getId()))
                .andExpect(jsonPath("$.conteudo[0].favorita").value(false));
    }
}
