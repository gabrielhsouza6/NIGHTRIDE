package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.projeto.musica.exception.ArquivoInvalidoException;
import org.junit.jupiter.api.Test;

class LetraSincronizadaTest {

    private static final String LETRA = "oi tchau\n\nfim";

    @Test
    void semTemposTiraAsMarcasDeLinhaEDePalavra() {
        assertEquals("oi tchau", LetraSincronizada.semTempos("[00:01.00] <00:01.00>oi <00:01.50>tchau"));
    }

    @Test
    void aceitaTemposQueConferemComOTexto() {
        assertDoesNotThrow(() -> LetraSincronizada.validarParaLetra(
                "[00:01.00] <00:01.00>oi <00:01.50>tchau\n[00:03.00] <00:03.00>fim", LETRA, 10));
    }

    @Test
    void recusaMarcasDecrescentes() {
        recusaTempo("[00:01.00] <00:02.00>oi <00:01.00>tchau\n[00:03.00] <00:03.00>fim");
    }

    @Test
    void recusaMarcaDepoisDaDuracao() {
        recusaTempo("[00:01.00] <00:01.00>oi <00:01.50>tchau\n[00:12.00] <00:12.00>fim");
    }

    @Test
    void recusaPalavraDiferente() {
        recusa("[00:01.00] <00:01.00>oi tchauu\n[00:03.00] <00:03.00>fim");
    }

    @Test
    void recusaPalavraSemMarca() {
        recusa("[00:01.00] <00:01.00>oi tchau\n[00:03.00] <00:03.00>fim");
    }

    @Test
    void recusaMinutosAbsurdosSemQuebrar() {
        recusa("[99999999999:00.00] <99999999999:00.00>oi");
    }

    @Test
    void aceitaEspacoUnicodeNoTextoDaLetra() {
        assertDoesNotThrow(() -> LetraSincronizada.validarParaLetra(
                "[00:01.00] <00:01.00>olá <00:01.50>mundo", "olá\u00A0mundo", 10));
    }

    @Test
    void aceitaPalavraQueComecaComMenorQue() {
        String lrc = "[00:01.00] <00:01.00>eu <00:01.50><3";
        assertDoesNotThrow(() -> LetraSincronizada.validarParaLetra(lrc, "eu <3", 10));
        assertEquals("eu <3", LetraSincronizada.semTempos(lrc));
    }

    private static void recusaTempo(String lrc) {
        ArquivoInvalidoException e = assertThrows(ArquivoInvalidoException.class,
                () -> LetraSincronizada.validarParaLetra(lrc, LETRA, 10));
        assertEquals("Os tempos da letra estão fora de ordem ou passam do fim da música.", e.getMessage());
        assertEquals("letra", e.getCampo());
    }

    private static void recusa(String lrc) {
        ArquivoInvalidoException e = assertThrows(ArquivoInvalidoException.class,
                () -> LetraSincronizada.validarParaLetra(lrc, LETRA, 10));
        assertEquals("Os tempos da letra não conferem com o texto.", e.getMessage());
        assertEquals("letra", e.getCampo());
    }
}
