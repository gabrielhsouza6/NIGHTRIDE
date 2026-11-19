package com.projeto.musica.service;

import com.projeto.musica.dto.LetraResponse;
import com.projeto.musica.dto.MusicaDetalhe;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.model.Musica;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class MusicaService {

    private final MusicaRepository musicas;
    private final FavoritoRepository favoritos;
    private final MusicaMapper mapper;

    @Transactional(readOnly = true)
    public MusicaDetalhe detalhe(Long id, Long usuarioId) {
        Musica m = buscar(id);
        Boolean favorita = usuarioId == null ? null
                : !favoritos.idsFavoritas(usuarioId, List.of(id)).isEmpty();
        return mapper.paraDetalhe(m, usuarioId, favorita);
    }

    @Transactional(readOnly = true)
    public LetraResponse letra(Long id) {
        Musica m = buscar(id);
        return new LetraResponse(m.getLetra(), m.getLetraOrigem());
    }

    private Musica buscar(Long id) {
        return musicas.findById(id).orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
    }
}
