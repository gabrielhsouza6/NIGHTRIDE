package com.projeto.musica.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class LikeTest {

    @Test
    void escapaBarraPorcentagemESublinhado() {
        assertEquals("100\\%\\_a\\\\b", Like.escapar("100%_a\\b"));
    }

    @Test
    void nuloViraVazio() {
        assertEquals("", Like.escapar(null));
    }
}
