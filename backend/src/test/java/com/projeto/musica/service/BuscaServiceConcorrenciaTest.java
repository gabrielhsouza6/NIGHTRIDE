package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.projeto.musica.dto.BuscaResponse;
import com.projeto.musica.integracao.FaixaJamendo;
import com.projeto.musica.integracao.JamendoClient;
import com.projeto.musica.integracao.PaginaJamendo;
import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.OrdemBusca;
import com.projeto.musica.model.Origem;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

/** Simula a violação da chave única quando outra busca insere a mesma faixa entre o select e o insert. */
class BuscaServiceConcorrenciaTest {

    @Test
    void violacaoDeChaveUnicaRelePelaOrigemEIdExterno() {
        MusicaRepository musicas = mock(MusicaRepository.class);
        CatalogoService catalogo = mock(CatalogoService.class);
        JamendoClient jamendo = mock(JamendoClient.class);
        FaixaJamendo faixa = new FaixaJamendo("9", "T", "A", 10, null, null, false, null, null, Genero.OUTRO, null);
        Musica gravada = new Musica();
        gravada.setId(42L);
        gravada.setOrigem(Origem.JAMENDO);
        gravada.setTitulo("T");
        gravada.setArtista("A");
        gravada.setGenero(Genero.OUTRO);

        when(jamendo.buscar(any(), any(), any(), org.mockito.ArgumentMatchers.anyInt()))
                .thenReturn(new PaginaJamendo(List.of(faixa), false));
        when(catalogo.importar(faixa)).thenThrow(new DataIntegrityViolationException("dup"));
        when(musicas.findByOrigemAndIdExterno(Origem.JAMENDO, "9")).thenReturn(Optional.of(gravada));
        when(musicas.buscarPublicadas(any(), any(), any(), org.mockito.ArgumentMatchers.anyInt(),
                org.mockito.ArgumentMatchers.anyInt())).thenReturn(List.of());

        BuscaService busca = new BuscaService(musicas, mock(ReproducaoRepository.class),
                mock(FavoritoRepository.class), catalogo, jamendo, new MusicaMapper());
        BuscaResponse r = busca.buscar("tt", null, OrdemBusca.NOME, 0, 0, null);

        assertEquals(42L, r.itens().get(0).id());
    }
}
