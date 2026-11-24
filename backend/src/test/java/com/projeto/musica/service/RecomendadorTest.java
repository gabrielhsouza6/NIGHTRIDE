package com.projeto.musica.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.projeto.musica.model.Genero;
import com.projeto.musica.service.Recomendador.Candidata;
import com.projeto.musica.service.Recomendador.Escolhida;
import com.projeto.musica.service.Recomendador.Perfil;
import com.projeto.musica.service.Recomendador.Traco;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class RecomendadorTest {

    private static Traco traco(long id, Genero genero, String artista, Set<String> etiquetas, Integer andamento,
                               String voz) {
        return new Traco(id, genero, artista, etiquetas, andamento, voz);
    }

    private static Traco simples(long id, Genero genero, String artista) {
        return traco(id, genero, artista, Set.of(), null, null);
    }

    private static Candidata candidata(Traco t) {
        return new Candidata(t, 0, 0);
    }

    private static List<Long> ids(List<Escolhida> escolhidas) {
        return escolhidas.stream().map(Escolhida::id).toList();
    }

    @Test
    void asSementesMaisRecentesPesamMaisQueAsAntigas() {
        Perfil p = Recomendador.perfil(
                List.of(simples(1, Genero.JAZZ, "a"), simples(2, Genero.ROCK, "b"), simples(3, Genero.ROCK, "c")),
                List.of());
        assertThat(p.generos.get(Genero.ROCK)).isGreaterThan(p.generos.get(Genero.JAZZ) * 2);
        assertThat(p.generos.values().stream().mapToDouble(Double::doubleValue).sum()).isCloseTo(1.0,
                org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    void preferePareceComOQueAcabouDeTocar() {
        Perfil p = Recomendador.perfil(List.of(simples(1, Genero.ROCK, "banda x")), List.of());
        List<Escolhida> e = Recomendador.escolher(p, List.of(
                candidata(simples(10, Genero.JAZZ, "outra")),
                candidata(simples(11, Genero.ROCK, "outra")),
                candidata(simples(12, Genero.ROCK, "banda x"))), 3);
        assertThat(ids(e).getFirst()).isIn(11L, 12L);
        assertThat(ids(e).getLast()).isEqualTo(10L);
    }

    @Test
    void etiquetasAndamentoEVozDiferenciamMusicasDoMesmoGenero() {
        Traco semente = traco(1, Genero.ELETRONICA, "a", Set.of("electronic", "energetic", "synthesizer"), 4,
                "instrumental");
        Perfil p = Recomendador.perfil(List.of(semente), List.of());
        Traco parecida = traco(10, Genero.ELETRONICA, "b", Set.of("energetic", "synthesizer"), 3, "instrumental");
        Traco diferente = traco(11, Genero.ELETRONICA, "c", Set.of("calm", "piano"), 0, "vocal");
        assertThat(Recomendador.nota(p, candidata(parecida))).isGreaterThan(Recomendador.nota(p, candidata(diferente)));
    }

    @Test
    void variedadeNaoEnchendoAFilaComOMesmoArtista() {
        Perfil p = Recomendador.perfil(List.of(simples(1, Genero.POP, "estrela"), simples(2, Genero.POP, "estrela")),
                List.of());
        List<Escolhida> e = Recomendador.escolher(p, List.of(
                candidata(simples(10, Genero.POP, "estrela")),
                candidata(simples(11, Genero.POP, "estrela")),
                candidata(simples(12, Genero.POP, "estrela")),
                candidata(simples(13, Genero.POP, "vizinha")),
                candidata(simples(14, Genero.POP, "outra"))), 3);
        long mesmoArtista = ids(e).stream().filter(id -> id >= 10 && id <= 12).count();
        assertThat(mesmoArtista).isLessThanOrEqualTo(1);
    }

    @Test
    void quemOuviuAsSementesTambemOuviuContaPontos() {
        Perfil p = Recomendador.perfil(List.of(simples(1, Genero.ROCK, "a")), List.of());
        Candidata semCoescuta = new Candidata(simples(10, Genero.JAZZ, "b"), 0, 0);
        Candidata comCoescuta = new Candidata(simples(11, Genero.JAZZ, "c"), 1, 0);
        assertThat(ids(Recomendador.escolher(p, List.of(semCoescuta, comCoescuta), 1))).containsExactly(11L);
    }

    @Test
    void semSementeNemHistoricoValeAPopularidade() {
        Perfil p = Recomendador.perfil(List.of(), List.of());
        assertThat(p.vazio).isTrue();
        List<Escolhida> e = Recomendador.escolher(p, List.of(
                new Candidata(simples(10, Genero.ROCK, "a"), 0, 0.2),
                new Candidata(simples(11, Genero.JAZZ, "b"), 0, 0.9)), 2);
        assertThat(ids(e)).containsExactly(11L, 10L);
    }

    @Test
    void historicoEntraQuandoNaoHaSementes() {
        Perfil p = Recomendador.perfil(List.of(), List.of(simples(1, Genero.REGGAE, "a"), simples(2, Genero.REGGAE, "b")));
        assertThat(p.generos.get(Genero.REGGAE)).isCloseTo(1.0, org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    void pedeMaisDoQueExisteDevolveOQueHa() {
        Perfil p = Recomendador.perfil(List.of(simples(1, Genero.ROCK, "a")), List.of());
        assertThat(Recomendador.escolher(p, List.of(candidata(simples(10, Genero.ROCK, "b"))), 5)).hasSize(1);
        assertThat(Recomendador.escolher(p, List.of(), 5)).isEmpty();
    }
}
