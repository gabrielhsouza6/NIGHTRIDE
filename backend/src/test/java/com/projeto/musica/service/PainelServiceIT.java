package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.projeto.musica.dto.PainelMusica;
import com.projeto.musica.dto.PainelResponse;
import com.projeto.musica.dto.ReproducoesDia;
import com.projeto.musica.model.Favorito;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.model.Playlist;
import com.projeto.musica.model.PlaylistItem;
import com.projeto.musica.model.Reproducao;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.PlaylistRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import com.projeto.musica.repository.UsuarioRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class PainelServiceIT {

    private static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    /** 25/11/2026 12:00 em São Paulo (UTC-3). */
    private static final Instant AGORA = Instant.parse("2026-11-25T15:00:00Z");
    private static final LocalDate HOJE = LocalDate.of(2026, 11, 25);

    @TestConfiguration
    static class RelogioFixo {
        @Bean
        @Primary
        Clock relogioFixo() {
            return Clock.fixed(AGORA, SP);
        }
    }

    @Autowired
    MockMvc mvc;
    @Autowired
    PainelService painel;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    MusicaRepository musicas;
    @Autowired
    ReproducaoRepository reproducoes;
    @Autowired
    FavoritoRepository favoritos;
    @Autowired
    PlaylistRepository playlists;
    @Autowired
    TokenService tokens;

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setUsername("pn" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Pn");
        return usuarios.save(u);
    }

    private Musica musica(Usuario publicador, String titulo, Integer duracao) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setPublicador(publicador);
        m.setTitulo(titulo);
        m.setArtista("Artista");
        m.setGenero(Genero.POP);
        m.setDuracaoSegundos(duracao);
        return musicas.save(m);
    }

    private void tocar(Usuario u, Musica m, Instant quando, boolean completa) {
        Reproducao r = new Reproducao();
        r.setUsuario(u);
        r.setMusica(m);
        r.setTocadaEm(quando);
        r.setCompleta(completa);
        reproducoes.save(r);
    }

    private void favoritar(Usuario u, Musica m) {
        Favorito f = new Favorito();
        f.setUsuario(u);
        f.setMusica(m);
        favoritos.save(f);
    }

    private void naPlaylist(Usuario dono, Musica... itens) {
        Playlist p = new Playlist();
        p.setNome("Lista");
        p.setDono(dono);
        int pos = 0;
        for (Musica m : itens) {
            PlaylistItem i = new PlaylistItem();
            i.setPlaylist(p);
            i.setMusica(m);
            i.setPosicao(pos++);
            p.getItens().add(i);
        }
        playlists.save(p);
    }

    private String bearer(Usuario u) {
        return "Bearer " + tokens.gerar(u).token();
    }

    private PainelMusica linha(PainelResponse r, Musica m) {
        return r.musicas().stream().filter(x -> x.id().equals(m.getId())).findFirst().orElseThrow();
    }

    @Test
    void painelSomaSoMinhasMusicas() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica minha = musica(eu, "Minha", 120);
        Musica alheia = musica(outro, "Alheia", 120);
        tocar(outro, minha, AGORA, false);
        tocar(outro, alheia, AGORA, true);
        favoritar(outro, alheia);

        PainelResponse r = painel.painel(eu.getId());
        assertEquals(1, r.totalReproducoes());
        assertEquals(0, r.totalFavoritos());
        assertEquals(1, r.musicas().size());
        assertEquals(minha.getId(), r.musicas().get(0).id());
    }

    @Test
    void reproducoesDoProprioPublicadorNaoContam() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica m = musica(eu, "M", 120);
        tocar(eu, m, AGORA, true);
        tocar(eu, m, AGORA, true);
        tocar(eu, m, AGORA, false);
        tocar(outro, m, AGORA, true);
        tocar(outro, m, AGORA, false);

        PainelResponse r = painel.painel(eu.getId());
        assertEquals(2, r.totalReproducoes());
        assertEquals(2, r.minutosOuvidos());
        assertEquals(2, linha(r, m).reproducoes());
        assertEquals(2, linha(r, m).minutosOuvidos());
        assertEquals(2, r.reproducoesPorDia().get(29).total());
        assertEquals(2, r.reproducoesPorDia().stream().mapToLong(ReproducoesDia::total).sum());
    }

    @Test
    void minutosUsamSoEscutasCompletas() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica com = musica(eu, "Com", 180);
        Musica sem = musica(eu, "Sem", null);
        for (int i = 0; i < 2; i++) {
            tocar(outro, com, AGORA, true);
        }
        for (int i = 0; i < 3; i++) {
            tocar(outro, com, AGORA, false);
        }
        tocar(outro, sem, AGORA, true);

        PainelResponse r = painel.painel(eu.getId());
        assertEquals(6, linha(r, com).minutosOuvidos());
        assertEquals(0, linha(r, sem).minutosOuvidos());
        assertEquals(6, r.minutosOuvidos());
        assertEquals(6, r.totalReproducoes());
    }

    @Test
    void minutosDoTotalArredondamUmaVezSo() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica a = musica(eu, "A", 90);
        Musica b = musica(eu, "B", 90);
        tocar(outro, a, AGORA, true);
        tocar(outro, b, AGORA, true);

        PainelResponse r = painel.painel(eu.getId());
        assertEquals(1, linha(r, a).minutosOuvidos());
        assertEquals(1, linha(r, b).minutosOuvidos());
        assertEquals(3, r.minutosOuvidos());
    }

    @Test
    void emPlaylistsContaPlaylistsDistintas() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica a = musica(eu, "A", 100);
        Musica b = musica(eu, "B", 100);
        naPlaylist(outro, a, b);
        favoritar(outro, a);
        favoritar(eu, a);

        PainelResponse r = painel.painel(eu.getId());
        assertEquals(1, r.totalEmPlaylists());
        assertEquals(1, linha(r, a).emPlaylists());
        assertEquals(1, linha(r, b).emPlaylists());
        assertEquals(2, r.totalFavoritos());
        assertEquals(2, linha(r, a).favoritos());
    }

    @Test
    void reproducoesPorDiaTem30EntradasComZeros() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica m = musica(eu, "M", 100);
        tocar(outro, m, AGORA, false);
        tocar(outro, m, AGORA.minus(3, ChronoUnit.DAYS), false);
        tocar(outro, m, AGORA.minus(31, ChronoUnit.DAYS), false);

        List<ReproducoesDia> dias = painel.painel(eu.getId()).reproducoesPorDia();
        assertEquals(30, dias.size());
        assertEquals(HOJE.minusDays(29), dias.get(0).data());
        assertEquals(HOJE, dias.get(29).data());
        assertEquals(1, dias.get(29).total());
        assertEquals(1, dias.get(26).total());
        assertEquals(2, dias.stream().filter(d -> d.total() > 0).count());
        assertEquals(2, dias.stream().mapToLong(ReproducoesDia::total).sum());
    }

    @Test
    void diaUsaOFusoDeSaoPauloENaoUtc() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica m = musica(eu, "M", 100);
        // 26/11 01:00 UTC = 25/11 22:00 em São Paulo (hoje)
        tocar(outro, m, Instant.parse("2026-11-26T01:00:00Z"), false);
        // 24/11 02:00 UTC = 23/11 23:00 em São Paulo (hoje - 2)
        tocar(outro, m, Instant.parse("2026-11-24T02:00:00Z"), false);
        // 27/10 02:59 UTC = 26/10 23:59 em São Paulo, antes do início da janela (27/10)
        tocar(outro, m, Instant.parse("2026-10-27T02:59:00Z"), false);

        List<ReproducoesDia> dias = painel.painel(eu.getId()).reproducoesPorDia();
        assertEquals(1, dias.get(29).total());
        assertEquals(1, dias.get(27).total());
        assertEquals(2, dias.stream().mapToLong(ReproducoesDia::total).sum());
    }

    @Test
    void musicaForaDoPainelSaiDosTotaisMasFicaNaLista() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica dentro = musica(eu, "Dentro", 60);
        Musica fora = musica(eu, "Fora", 60);
        tocar(outro, dentro, AGORA, true);
        tocar(outro, fora, AGORA, true);
        tocar(outro, fora, AGORA, true);
        favoritar(eu, fora);
        naPlaylist(eu, fora);
        painel.definirNoPainel(eu.getId(), fora.getId(), false);

        PainelResponse r = painel.painel(eu.getId());
        assertEquals(1, r.totalReproducoes());
        assertEquals(1, r.minutosOuvidos());
        assertEquals(0, r.totalFavoritos());
        assertEquals(0, r.totalEmPlaylists());
        assertEquals(1, r.reproducoesPorDia().get(29).total());
        assertEquals(2, r.musicas().size());
        PainelMusica l = linha(r, fora);
        assertFalse(l.noPainel());
        assertEquals(2, l.reproducoes());
        assertEquals(1, l.favoritos());
        assertTrue(linha(r, dentro).noPainel());
    }

    @Test
    void todasForaDoPainelZeraTotais() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        Musica a = musica(eu, "A", 60);
        Musica b = musica(eu, "B", 60);
        tocar(outro, a, AGORA, true);
        favoritar(eu, b);
        naPlaylist(eu, a, b);
        painel.definirNoPainel(eu.getId(), a.getId(), false);
        painel.definirNoPainel(eu.getId(), b.getId(), false);

        PainelResponse r = painel.painel(eu.getId());
        assertEquals(0, r.totalReproducoes());
        assertEquals(0, r.minutosOuvidos());
        assertEquals(0, r.totalFavoritos());
        assertEquals(0, r.totalEmPlaylists());
        assertEquals(30, r.reproducoesPorDia().size());
        assertTrue(r.reproducoesPorDia().stream().allMatch(d -> d.total() == 0));
        assertEquals(2, r.musicas().size());
    }

    @Test
    void semMusicasPublicadasTudoZero() {
        PainelResponse r = painel.painel(usuario().getId());
        assertEquals(0, r.totalReproducoes());
        assertEquals(0, r.minutosOuvidos());
        assertEquals(0, r.totalFavoritos());
        assertEquals(0, r.totalEmPlaylists());
        assertEquals(30, r.reproducoesPorDia().size());
        assertTrue(r.musicas().isEmpty());
    }

    @Test
    void listaVemDaMaisRecenteParaAMaisAntiga() {
        Usuario eu = usuario();
        Musica velha = musica(eu, "Velha", 60);
        velha.setCriadoEm(AGORA.minus(5, ChronoUnit.DAYS));
        musicas.save(velha);
        Musica nova = musica(eu, "Nova", 60);
        nova.setCriadoEm(AGORA);
        musicas.save(nova);

        List<PainelMusica> l = painel.painel(eu.getId()).musicas();
        assertEquals(nova.getId(), l.get(0).id());
        assertEquals(AGORA, l.get(0).publicadaEm());
        assertEquals(velha.getId(), l.get(1).id());
    }

    @Test
    void definirNoPainelPeloEndpointGrava204() throws Exception {
        Usuario eu = usuario();
        Musica m = musica(eu, "M", 60);
        mvc.perform(put("/api/painel/musicas/" + m.getId()).header("Authorization", bearer(eu))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"noPainel\":false}"))
                .andExpect(status().isNoContent());
        assertFalse(musicas.findById(m.getId()).orElseThrow().isNoPainel());
        mvc.perform(get("/api/painel").header("Authorization", bearer(eu)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.musicas[0].noPainel").value(false))
                .andExpect(jsonPath("$.reproducoesPorDia.length()").value(30));
    }

    @Test
    void definirNoPainelDeOutroDa404() throws Exception {
        Usuario eu = usuario();
        Musica alheia = musica(usuario(), "Alheia", 60);
        mvc.perform(put("/api/painel/musicas/" + alheia.getId()).header("Authorization", bearer(eu))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"noPainel\":false}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.mensagem").value("Música não encontrada."));
        assertTrue(musicas.findById(alheia.getId()).orElseThrow().isNoPainel());
    }

    @Test
    void definirNoPainelSemCorpoDa400() throws Exception {
        Usuario eu = usuario();
        Musica m = musica(eu, "M", 60);
        mvc.perform(put("/api/painel/musicas/" + m.getId()).header("Authorization", bearer(eu))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.noPainel").value("Informe se a música conta no painel."));
        mvc.perform(put("/api/painel/musicas/" + m.getId()).header("Authorization", bearer(eu)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void painelSemTokenDa401() throws Exception {
        mvc.perform(get("/api/painel")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/painel/musicas/1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"noPainel\":true}")).andExpect(status().isUnauthorized());
    }
}
