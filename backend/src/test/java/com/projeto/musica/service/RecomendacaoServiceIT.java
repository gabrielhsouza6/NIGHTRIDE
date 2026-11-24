package com.projeto.musica.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.RecomendacaoResponse;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.integracao.InfoMusical;
import com.projeto.musica.integracao.JamendoClient;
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
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class RecomendacaoServiceIT {

    @Autowired
    MockMvc mvc;
    @Autowired
    RecomendacaoService servico;
    @Autowired
    MusicaRepository musicas;
    @Autowired
    ReproducaoRepository reproducoes;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    FavoritoRepository favoritos;
    @Autowired
    TokenService tokens;
    /** Nenhum teste acessa a internet. */
    @MockitoBean
    JamendoClient jamendo;

    @BeforeEach
    void limpar() {
        favoritos.deleteAll();
        reproducoes.deleteAll();
        musicas.deleteAll();
    }

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setUsername("rec" + System.nanoTime());
        u.setEmail(u.getUsername() + "@x.com");
        u.setSenhaHash("x");
        u.setNomeExibicao("Rec");
        return usuarios.save(u);
    }

    private Musica musica(String titulo, Genero genero, String artista) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setTitulo(titulo);
        m.setArtista(artista);
        m.setGenero(genero);
        return musicas.save(m);
    }

    private void tocou(Usuario u, Musica m, Instant quando) {
        Reproducao r = new Reproducao();
        r.setUsuario(u);
        r.setMusica(m);
        r.setTocadaEm(quando);
        reproducoes.save(r);
    }

    private static List<Long> ids(RecomendacaoResponse r) {
        return r.musicas().stream().map(MusicaResumo::id).toList();
    }

    /** Acervo com bastante rock e jazz, para o Jamendo não ser necessário. */
    private List<Musica> acervo() {
        List<Musica> lista = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            lista.add(musica("Rock " + i, Genero.ROCK, "banda " + (i % 6)));
            lista.add(musica("Jazz " + i, Genero.JAZZ, "trio " + (i % 6)));
        }
        return lista;
    }

    @Test
    void continuaNoGeneroDoQueAcabouDeTocarSemRepetirAFila() {
        Usuario u = usuario();
        List<Musica> acervo = acervo();
        Musica semente = acervo.get(0);
        Musica naFila = acervo.get(2);
        RecomendacaoResponse r = servico.continuar(u.getId(), List.of(semente.getId()),
                List.of(semente.getId(), naFila.getId()), 5);
        assertThat(r.musicas()).hasSize(5);
        assertThat(r.musicas()).allMatch(m -> m.genero() == Genero.ROCK);
        assertThat(ids(r)).doesNotContain(semente.getId(), naFila.getId());
        verify(jamendo, never()).semelhantes(any(), any(), anyInt());
    }

    @Test
    void naoRepeteOQueOOuvinteTocouNosUltimosDiasNemAPropriaMusica() {
        Usuario u = usuario();
        List<Musica> acervo = acervo();
        Musica semente = acervo.get(0);
        Musica tocadaOntem = acervo.get(2);
        tocou(u, tocadaOntem, Instant.now().minus(1, ChronoUnit.DAYS));
        Musica minha = acervo.get(4);
        minha.setPublicador(u);
        musicas.save(minha);
        RecomendacaoResponse r = servico.continuar(u.getId(), List.of(semente.getId()), List.of(semente.getId()), 10);
        assertThat(ids(r)).doesNotContain(tocadaOntem.getId(), minha.getId());
    }

    @Test
    void quemOuviuAMesmaMusicaInfluenciaASugestao() {
        Usuario eu = usuario();
        Usuario outro = usuario();
        List<Musica> acervo = acervo();
        Musica semente = acervo.get(0);
        Musica jazzQueOOutroOuve = acervo.get(1);
        tocou(outro, semente, Instant.now().minus(10, ChronoUnit.DAYS));
        tocou(outro, jazzQueOOutroOuve, Instant.now().minus(10, ChronoUnit.DAYS));
        RecomendacaoResponse r = servico.continuar(eu.getId(), List.of(semente.getId()), List.of(semente.getId()), 5);
        assertThat(ids(r)).contains(jazzQueOOutroOuve.getId());
    }

    @Test
    void acervoPequenoBuscaParecidasNoJamendoEGuardaOSom() {
        Usuario u = usuario();
        Musica semente = musica("Única", Genero.ELETRONICA, "solo");
        when(jamendo.semelhantes(any(), any(), anyInt())).thenReturn(List.of(new FaixaJamendo("j1", "Noite", "Synth",
                200, "https://a/1.mp3", null, false, null, null, Genero.ELETRONICA, null,
                new InfoMusical(List.of("electronic", "energetic"), "high", "instrumental"))));
        RecomendacaoResponse r = servico.continuar(u.getId(), List.of(semente.getId()), List.of(semente.getId()), 5);
        assertThat(r.musicas()).extracting(MusicaResumo::titulo).contains("Noite");
        Musica importada = musicas.findByOrigemAndIdExterno(Origem.JAMENDO, "j1").orElseThrow();
        assertThat(importada.getEtiquetas()).isEqualTo("electronic,energetic");
        assertThat(importada.getAndamento()).isEqualTo("high");
        assertThat(importada.getVoz()).isEqualTo("instrumental");
    }

    @Test
    void jamendoForaDoArUsaSoOAcervo() {
        Usuario u = usuario();
        Musica semente = musica("Única", Genero.ELETRONICA, "solo");
        Musica outra = musica("Outra", Genero.ELETRONICA, "dupla");
        when(jamendo.semelhantes(any(), any(), anyInt())).thenThrow(new ServicoExternoException("fora do ar"));
        RecomendacaoResponse r = servico.continuar(u.getId(), List.of(semente.getId()), List.of(semente.getId()), 5);
        assertThat(r.externoIndisponivel()).isTrue();
        assertThat(ids(r)).containsExactly(outra.getId());
    }

    @Test
    void rotaExigeLoginEResponde() throws Exception {
        mvc.perform(get("/api/recomendacoes/continuacao")).andExpect(status().isUnauthorized());
        Usuario u = usuario();
        List<Musica> acervo = acervo();
        long semente = acervo.get(0).getId();
        mvc.perform(get("/api/recomendacoes/continuacao")
                        .param("sementes", String.valueOf(semente))
                        .param("excluir", String.valueOf(semente))
                        .param("quantidade", "3")
                        .header("Authorization", "Bearer " + tokens.gerar(u).token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.musicas.length()").value(3))
                .andExpect(jsonPath("$.externoIndisponivel").value(false));
    }
}
