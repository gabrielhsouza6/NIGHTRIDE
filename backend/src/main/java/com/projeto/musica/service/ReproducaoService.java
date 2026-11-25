package com.projeto.musica.service;

import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.Pagina;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Reproducao;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.ReproducaoRepository;
import com.projeto.musica.repository.UsuarioRepository;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ReproducaoService {

    private static final int TAMANHO_PAGINA = 20;

    private final ReproducaoRepository reproducoes;
    private final MusicaRepository musicas;
    private final UsuarioRepository usuarios;
    private final FavoritoRepository favoritos;
    private final MusicaMapper mapper;

    @Transactional
    public Long registrar(Long usuarioId, Long musicaId) {
        Musica m = musicas.findById(musicaId)
                .orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
        Reproducao r = new Reproducao();
        r.setUsuario(usuarios.getReferenceById(usuarioId));
        r.setMusica(m);
        return reproducoes.save(r).getId();
    }

    @Transactional
    public void marcarCompleta(Long usuarioId, Long reproducaoId) {
        Reproducao r = reproducoes.findByIdAndUsuarioId(reproducaoId, usuarioId)
                .orElseThrow(() -> new NaoEncontradoException("Reprodução não encontrada."));
        r.setCompleta(true);
    }

    @Transactional(readOnly = true)
    public Pagina<MusicaResumo> historico(Long usuarioId, int page) {
        Page<Musica> pagina = reproducoes.historico(usuarioId, PageRequest.of(Math.max(page, 0), TAMANHO_PAGINA));
        List<Long> ids = pagina.getContent().stream().map(Musica::getId).toList();
        Set<Long> favoritas = ids.isEmpty() ? Set.of() : favoritos.idsFavoritas(usuarioId, ids);
        return Pagina.de(pagina, m -> mapper.paraResumo(m, favoritas.contains(m.getId())));
    }
}
