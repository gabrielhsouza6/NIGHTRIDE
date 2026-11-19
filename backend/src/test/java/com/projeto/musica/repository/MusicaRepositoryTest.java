package com.projeto.musica.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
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
}
