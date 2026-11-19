package com.projeto.musica.service;

import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.Pagina;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.model.Favorito;
import com.projeto.musica.model.Musica;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class FavoritoService {

    private static final int TAMANHO_PAGINA = 20;

    private final FavoritoRepository favoritos;
    private final MusicaRepository musicas;
    private final UsuarioRepository usuarios;
    private final MusicaMapper mapper;

    /**
     * Sem @Transactional de classe de propósito: a inserção precisa ser commitada (ou falhar) sozinha para que a
     * violação de chave única de um insert concorrente seja engolida aqui. Dentro de uma transação externa, a
     * exceção marcaria a transação como rollback-only e o commit quebraria depois.
     */
    public void favoritar(Long usuarioId, Long musicaId) {
        Musica m = musicas.findById(musicaId)
                .orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
        if (favoritos.findByUsuarioIdAndMusicaId(usuarioId, musicaId).isPresent()) {
            return;
        }
        Favorito f = new Favorito();
        f.setUsuario(usuarios.getReferenceById(usuarioId));
        f.setMusica(m);
        try {
            favoritos.saveAndFlush(f);
        }
        catch (DataIntegrityViolationException e) {
            // só é corrida de duplicata se a linha já existe; qualquer outra violação (FK etc.) propaga
            if (favoritos.findByUsuarioIdAndMusicaId(usuarioId, musicaId).isEmpty()) {
                throw e;
            }
        }
    }

    @Transactional
    public void desfavoritar(Long usuarioId, Long musicaId) {
        favoritos.findByUsuarioIdAndMusicaId(usuarioId, musicaId).ifPresent(favoritos::delete);
    }

    @Transactional(readOnly = true)
    public Pagina<MusicaResumo> listar(Long usuarioId, int page) {
        Page<Favorito> pagina = favoritos.findByUsuarioIdOrderByCriadoEmDesc(usuarioId,
                PageRequest.of(Math.max(page, 0), TAMANHO_PAGINA));
        return Pagina.de(pagina, f -> mapper.paraResumo(f.getMusica(), true));
    }
}
