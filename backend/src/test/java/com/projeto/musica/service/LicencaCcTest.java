package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

class LicencaCcTest {

    @Test
    void converteUrlEmNome() {
        assertEquals("CC BY-NC-SA 3.0", LicencaCc.nome("https://creativecommons.org/licenses/by-nc-sa/3.0/"));
        assertEquals("CC BY 4.0", LicencaCc.nome("http://creativecommons.org/licenses/by/4.0/"));
    }

    @Test
    void foraDoPadraoDevolveNull() {
        assertNull(LicencaCc.nome(null));
        assertNull(LicencaCc.nome("https://exemplo.com"));
    }
}
