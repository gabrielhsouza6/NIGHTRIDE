package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.repository.MusicaRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;

@DataJpaTest
@Import(CatalogoService.class)
class CatalogoServiceTest {

    @Autowired
    CatalogoService catalogo;
    @Autowired
    MusicaRepository repository;

    private static FaixaJamendo faixa(String titulo) {
        return new FaixaJamendo("999", titulo, "Banda", 120, "http://a/audio", "http://a/dl", true,
                "http://a/capa.jpg", "http://a/lic", Genero.ROCK, java.time.LocalDate.of(2020, 5, 1));
    }

    @Test
    void importarDuasVezesAtualizaSemDuplicar() {
        Musica primeira = catalogo.importar(faixa("Antigo"));
        Musica segunda = catalogo.importar(faixa("Novo"));
        repository.flush();
        assertEquals(primeira.getId(), segunda.getId());
        assertEquals(1, repository.count());
        assertEquals("Novo", repository.findById(primeira.getId()).orElseThrow().getTitulo());
        assertEquals(java.time.LocalDate.of(2020, 5, 1), repository.findById(primeira.getId()).orElseThrow().getLancadaEm());
    }
}
