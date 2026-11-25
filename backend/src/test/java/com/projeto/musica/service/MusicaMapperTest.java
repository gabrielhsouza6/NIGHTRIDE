package com.projeto.musica.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class MusicaMapperTest {

    private final MusicaMapper mapper = new MusicaMapper();

    private Musica musica(Origem origem) {
        Musica m = new Musica();
        ReflectionTestUtils.setField(m, "id", 7L);
        m.setOrigem(origem);
        m.setTitulo("Mar");
        m.setArtista("Banda");
        m.setGenero(Genero.ROCK);
        m.setDuracaoSegundos(215);
        return m;
    }

    @Test
    void resumoDePublicadaComCapaLocalApontaParaARotaDaCapa() {
        Musica m = musica(Origem.PUBLICADA);
        m.setCapaPath("capas/7.jpg");

        MusicaResumo r = mapper.paraResumo(m, null);

        assertThat(r.id()).isEqualTo(7L);
        assertThat(r.titulo()).isEqualTo("Mar");
        assertThat(r.artista()).isEqualTo("Banda");
        assertThat(r.genero()).isEqualTo(Genero.ROCK);
        assertThat(r.duracaoSegundos()).isEqualTo(215);
        assertThat(r.origem()).isEqualTo(Origem.PUBLICADA);
        assertThat(r.capaUrl()).isEqualTo("/api/musicas/7/capa");
    }

    @Test
    void resumoDoJamendoSemCapaTemCapaUrlNula() {
        MusicaResumo r = mapper.paraResumo(musica(Origem.JAMENDO), null);

        assertThat(r.capaUrl()).isNull();
        assertThat(r.origem()).isEqualTo(Origem.JAMENDO);
    }

    @Test
    void favoritaNulaOuVerdadeiraEhRepassada() {
        Musica m = musica(Origem.PUBLICADA);

        assertThat(mapper.paraResumo(m, null).favorita()).isNull();
        assertThat(mapper.paraResumo(m, true).favorita()).isTrue();
    }
}
