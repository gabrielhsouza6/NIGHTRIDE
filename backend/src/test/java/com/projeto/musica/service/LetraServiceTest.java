package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.projeto.musica.dto.LetraResponse;
import com.projeto.musica.exception.ServicoExternoException;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.LetraLrclib;
import com.projeto.musica.integracao.LrclibClient;
import com.projeto.musica.model.LetraOrigem;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.MusicaRepository;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class LetraServiceTest {

    private MusicaRepository musicas;
    private LrclibClient lrclib;
    private JamendoClient jamendo;
    private LetraService servico;
    private Musica musica;

    @BeforeEach
    void preparar() {
        musicas = mock(MusicaRepository.class);
        lrclib = mock(LrclibClient.class);
        jamendo = mock(JamendoClient.class);
        servico = new LetraService(musicas, lrclib, jamendo);
        musica = new Musica();
        musica.setId(7L);
        musica.setOrigem(Origem.JAMENDO);
        musica.setIdExterno("1234");
        musica.setTitulo("Maré");
        musica.setArtista("Clara");
        musica.setDuracaoSegundos(180);
        when(musicas.findById(7L)).thenReturn(Optional.of(musica));
        when(musicas.gravarLetraBuscada(anyLong(), any(), any(), any())).thenReturn(1);
        when(lrclib.buscar(any(), any(), any())).thenReturn(Optional.empty());
    }

    @Test
    void letraDeQuemPublicouNaoConsultaNada() {
        musica.setLetra("minha letra");
        musica.setLetraOrigem(LetraOrigem.PUBLICADOR);
        musica.setLetraBuscada(true);
        LetraResponse r = servico.letra(7L);
        assertEquals("minha letra", r.letra());
        assertEquals(LetraOrigem.PUBLICADOR, r.origem());
        verify(lrclib, never()).buscar(any(), any(), any());
        verify(jamendo, never()).letra(any());
    }

    @Test
    void letraReconhecidaDoAudioEDevolvidaSemBuscarDeNovo() {
        musica.setLetra("verso reconhecido");
        musica.setLetraOrigem(LetraOrigem.TRANSCRICAO);
        musica.setLetraSincronizada("[00:01.00] verso reconhecido");
        musica.setLetraBuscada(true);
        LetraResponse r = servico.letra(7L);
        assertEquals("verso reconhecido", r.letra());
        assertEquals(LetraOrigem.TRANSCRICAO, r.origem());
        assertEquals("[00:01.00] verso reconhecido", r.sincronizada());
        verify(lrclib, never()).buscar(any(), any(), any());
        verify(jamendo, never()).letra(any());
        verify(musicas, never()).gravarLetraBuscada(anyLong(), any(), any(), any());
    }

    @Test
    void lrclibComTemposVemAntesDoJamendo() {
        when(lrclib.buscar("Maré", "Clara", 180))
                .thenReturn(Optional.of(new LetraLrclib("verso", "[00:01.00] verso")));
        LetraResponse r = servico.letra(7L);
        assertEquals(LetraOrigem.LRCLIB, r.origem());
        assertEquals("[00:01.00] verso", r.sincronizada());
        verify(jamendo, never()).letra(any());
        verify(musicas).gravarLetraBuscada(7L, "verso", LetraOrigem.LRCLIB, "[00:01.00] verso");
    }

    @Test
    void semTemposNoLrclibUsaALetraDoJamendo() {
        when(lrclib.buscar(any(), any(), any())).thenReturn(Optional.of(new LetraLrclib("texto do lrclib", null)));
        when(jamendo.letra("1234")).thenReturn("texto do artista");
        LetraResponse r = servico.letra(7L);
        assertEquals("texto do artista", r.letra());
        assertEquals(LetraOrigem.JAMENDO, r.origem());
        assertNull(r.sincronizada());
    }

    @Test
    void semJamendoFicaOTextoDoLrclib() {
        when(lrclib.buscar(any(), any(), any())).thenReturn(Optional.of(new LetraLrclib("texto do lrclib", null)));
        when(jamendo.letra("1234")).thenReturn(null);
        LetraResponse r = servico.letra(7L);
        assertEquals("texto do lrclib", r.letra());
        assertEquals(LetraOrigem.LRCLIB, r.origem());
    }

    @Test
    void lrclibSoComTemposGeraOTextoSemAsMarcas() {
        when(lrclib.buscar(any(), any(), any()))
                .thenReturn(Optional.of(new LetraLrclib(null, "[ar:Clara]\n[00:01.00] um\n[00:02.50][00:09.00] dois")));
        assertEquals("um\ndois", servico.letra(7L).letra());
    }

    @Test
    void musicaPublicadaSoProcuraNoLrclib() {
        musica.setOrigem(Origem.PUBLICADA);
        musica.setIdExterno(null);
        LetraResponse r = servico.letra(7L);
        assertNull(r.letra());
        verify(jamendo, never()).letra(any());
        // Nada achado e nada falhou: fica marcada como buscada, para não procurar a cada visita.
        verify(musicas).gravarLetraBuscada(7L, null, null, null);
    }

    @Test
    void falhaDeRedeSemResultadoNaoMarcaComoBuscada() {
        when(lrclib.buscar(any(), any(), any())).thenThrow(new ServicoExternoException("fora do ar"));
        when(jamendo.letra("1234")).thenReturn(null);
        LetraResponse r = servico.letra(7L);
        assertNull(r.letra());
        verify(musicas, never()).gravarLetraBuscada(anyLong(), any(), any(), any());
    }

    @Test
    void falhaNumaFonteMasAchouNaOutraGrava() {
        when(lrclib.buscar(any(), any(), any())).thenThrow(new ServicoExternoException("fora do ar"));
        when(jamendo.letra("1234")).thenReturn("texto do artista");
        assertEquals("texto do artista", servico.letra(7L).letra());
        verify(musicas).gravarLetraBuscada(7L, "texto do artista", LetraOrigem.JAMENDO, null);
    }

    @Test
    void seOutraGravacaoChegouAntesValeOQueEstaNoBanco() {
        when(jamendo.letra("1234")).thenReturn("texto do artista");
        when(musicas.gravarLetraBuscada(anyLong(), any(), any(), isNull())).thenReturn(0);
        Musica noBanco = new Musica();
        noBanco.setLetra("letra que quem publicou salvou");
        noBanco.setLetraOrigem(LetraOrigem.PUBLICADOR);
        when(musicas.findById(7L)).thenReturn(Optional.of(musica), Optional.of(noBanco));
        LetraResponse r = servico.letra(7L);
        assertEquals("letra que quem publicou salvou", r.letra());
        assertEquals(LetraOrigem.PUBLICADOR, r.origem());
    }
}
