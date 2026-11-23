package com.projeto.musica.model;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class GeneroTest {

    @Test
    void tagConhecidaViraGenero() {
        assertEquals(Genero.ROCK, Genero.daTagJamendo(List.of("indie", "Rock")));
    }

    @Test
    void primeiraTagDaListaVence() {
        assertEquals(Genero.ROCK, Genero.daTagJamendo(List.of("rock", "pop")));
        assertEquals(Genero.POP, Genero.daTagJamendo(List.of("POP", "rock")));
    }

    @Test
    void generoPedidoVenceQuandoEstaNaLista() {
        assertEquals(Genero.ROCK, Genero.daTagJamendo(List.of("pop", "country", "Rock"), Genero.ROCK));
        assertEquals(Genero.POP, Genero.daTagJamendo(List.of("pop", "jazz"), Genero.ROCK));
        assertEquals(Genero.POP, Genero.daTagJamendo(List.of("pop", "jazz"), Genero.OUTRO));
    }

    @Test
    void semTagConhecidaViraOutro() {
        assertEquals(Genero.OUTRO, Genero.daTagJamendo(List.of()));
        assertEquals(Genero.OUTRO, Genero.daTagJamendo(null));
    }
}
