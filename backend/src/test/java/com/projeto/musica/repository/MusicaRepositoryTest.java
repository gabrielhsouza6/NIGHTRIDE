package com.projeto.musica.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.OrdemBusca;
import com.projeto.musica.model.Origem;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;

@DataJpaTest
class MusicaRepositoryTest {

    @Autowired
    MusicaRepository repository;

    private Musica jamendo(String idExterno) {
        Musica m = new Musica();
        m.setOrigem(Origem.JAMENDO);
        m.setIdExterno(idExterno);
        m.setTitulo("Faixa");
        m.setArtista("Artista");
        m.setGenero(Genero.OUTRO);
        return m;
    }

    @Test
    void mesmoIdExternoNaMesmaOrigemViolaChaveUnica() {
        repository.saveAndFlush(jamendo("123"));
        assertThrows(DataIntegrityViolationException.class, () -> repository.saveAndFlush(jamendo("123")));
    }

    @Test
    void achaPorOrigemEIdExterno() {
        repository.saveAndFlush(jamendo("123"));
        var achada = repository.findByOrigemAndIdExterno(Origem.JAMENDO, "123");
        assertTrue(achada.isPresent());
        assertEquals("Faixa", achada.get().getTitulo());
        assertNotNull(achada.get().getCriadoEm());
    }

    private Musica publicada(String titulo) {
        return publicada(titulo, "Artista");
    }

    private Musica publicada(String titulo, String artista) {
        Musica m = new Musica();
        m.setOrigem(Origem.PUBLICADA);
        m.setTitulo(titulo);
        m.setArtista(artista);
        m.setGenero(Genero.POP);
        return repository.saveAndFlush(m);
    }

    private List<String> titulos(String termo, OrdemBusca ordem) {
        return repository.buscarPublicadas(termo, null, ordem, 0, 20).stream().map(Musica::getTitulo).toList();
    }

    @Test
    void termoComPorcentagemCasaLiteralmente() {
        publicada("100% amor");
        publicada("1000 amores");
        assertEquals(List.of("100% amor"), titulos("100%", OrdemBusca.NOME));
    }

    @Test
    void termoComSublinhadoCasaLiteralmente() {
        publicada("my_song");
        publicada("mysong");
        publicada("my-song");
        assertEquals(List.of("my_song"), titulos("my_song", OrdemBusca.NOME));
    }

    @Test
    void relevanciaComTermoEspecialMantemIgualdadeExata() {
        publicada("100% amor");
        publicada("100%");
        assertEquals(List.of("100%", "100% amor"), titulos("100%", OrdemBusca.RELEVANCIA));
    }

    @Test
    void relevanciaComTermoEspecialMantemArtistaIgualAntesDeArtistaQueContem() {
        publicada("aaa", "x 100%");
        publicada("zzz", "100%");
        assertEquals(List.of("zzz", "aaa"), titulos("100%", OrdemBusca.RELEVANCIA));
    }
}
