package com.projeto.musica.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.projeto.musica.model.Favorito;
import com.projeto.musica.model.Musica;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.UsuarioRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

class FavoritoServiceTest {

    private final FavoritoRepository favoritos = mock(FavoritoRepository.class);
    private final MusicaRepository musicas = mock(MusicaRepository.class);
    private final UsuarioRepository usuarios = mock(UsuarioRepository.class);
    private final FavoritoService servico = new FavoritoService(favoritos, musicas, usuarios, new MusicaMapper());

    private void musicaExiste() {
        when(musicas.findById(7L)).thenReturn(Optional.of(new Musica()));
    }

    @Test
    void violacaoComLinhaJaExistenteEhCorridaDeDuplicataENaoErra() {
        musicaExiste();
        // antes do insert: ausente; após a violação: presente (outra requisição gravou)
        when(favoritos.findByUsuarioIdAndMusicaId(1L, 7L))
                .thenReturn(Optional.empty(), Optional.of(new Favorito()));
        when(favoritos.saveAndFlush(any(Favorito.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key"));

        assertDoesNotThrow(() -> servico.favoritar(1L, 7L));
    }

    @Test
    void violacaoSemLinhaExistenteSePropaga() {
        musicaExiste();
        // antes e depois do insert: ausente, então a violação é outra (ex.: FK) e deve propagar
        when(favoritos.findByUsuarioIdAndMusicaId(1L, 7L)).thenReturn(Optional.empty());
        DataIntegrityViolationException erro = new DataIntegrityViolationException("foreign key");
        when(favoritos.saveAndFlush(any(Favorito.class))).thenThrow(erro);

        assertThrows(DataIntegrityViolationException.class, () -> servico.favoritar(1L, 7L));
        verify(favoritos).saveAndFlush(any(Favorito.class));
    }
}
