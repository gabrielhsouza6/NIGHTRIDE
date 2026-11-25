package com.projeto.musica.service;

import com.projeto.musica.dto.Pagina;
import com.projeto.musica.dto.PlaylistDetalhe;
import com.projeto.musica.dto.PlaylistItemResponse;
import com.projeto.musica.dto.PlaylistRequest;
import com.projeto.musica.dto.PlaylistResumo;
import com.projeto.musica.dto.PublicadorResumo;
import com.projeto.musica.exception.ConflitoException;
import com.projeto.musica.exception.NaoEncontradoException;
import com.projeto.musica.exception.ProibidoException;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Playlist;
import com.projeto.musica.model.PlaylistFavorita;
import com.projeto.musica.model.PlaylistItem;
import com.projeto.musica.model.Usuario;
import com.projeto.musica.repository.FavoritoRepository;
import com.projeto.musica.repository.MusicaRepository;
import com.projeto.musica.repository.PlaylistFavoritaRepository;
import com.projeto.musica.repository.PlaylistItemRepository;
import com.projeto.musica.repository.PlaylistRepository;
import com.projeto.musica.repository.UsuarioRepository;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class PlaylistService {

    private static final int TAMANHO_PAGINA = 20;
    private static final int MAX_ITENS = 500;
    private static final String NAO_ENCONTRADA = "Playlist não encontrada.";

    private final PlaylistRepository playlists;
    private final PlaylistItemRepository itensRepo;
    private final MusicaRepository musicas;
    private final UsuarioRepository usuarios;
    private final FavoritoRepository favoritos;
    private final PlaylistFavoritaRepository playlistsFavoritas;
    private final MusicaMapper mapper;

    public PlaylistDetalhe criar(Long usuarioId, PlaylistRequest req) {
        Playlist p = new Playlist();
        p.setDono(usuarios.getReferenceById(usuarioId));
        p.setPublica(false);
        aplicar(p, req);
        playlists.save(p);
        return detalhe(p, usuarioId);
    }

    @Transactional(readOnly = true)
    public List<PlaylistResumo> minhas(Long usuarioId) {
        return playlists.resumosDoDono(usuarioId);
    }

    @Transactional(readOnly = true)
    public PlaylistDetalhe ver(Long usuarioId, Long id) {
        Playlist p = playlists.findById(id).orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADA));
        if (!ehDono(p, usuarioId) && !p.isPublica()) {
            throw new NaoEncontradoException(NAO_ENCONTRADA);
        }
        return detalhe(p, usuarioId);
    }

    public PlaylistDetalhe editar(Long usuarioId, Long id, PlaylistRequest req) {
        Playlist p = paraEscrita(usuarioId, id);
        aplicar(p, req);
        return detalhe(p, usuarioId);
    }

    public void apagar(Long usuarioId, Long id) {
        Playlist p = paraEscrita(usuarioId, id);
        playlistsFavoritas.deleteByPlaylistId(p.getId());
        playlists.delete(p);
    }

    public PlaylistItemResponse adicionar(Long usuarioId, Long id, Long musicaId) {
        Playlist p = paraEscrita(usuarioId, id);
        Musica m = musicas.findById(musicaId).orElseThrow(() -> new NaoEncontradoException("Música não encontrada."));
        if (p.getItens().size() >= MAX_ITENS) {
            throw new ConflitoException(null, "Uma playlist pode ter no máximo 500 músicas.");
        }
        PlaylistItem item = new PlaylistItem();
        item.setPlaylist(p);
        item.setMusica(m);
        int pos = 0;
        for (PlaylistItem existente : p.getItens().stream()
                .sorted(Comparator.comparingInt(PlaylistItem::getPosicao)).toList()) {
            existente.setPosicao(pos++);
        }
        item.setPosicao(pos);
        p.getItens().add(item);
        itensRepo.saveAndFlush(item);
        Boolean fav = favoritos.idsFavoritas(usuarioId, List.of(musicaId)).contains(musicaId);
        return new PlaylistItemResponse(item.getId(), item.getPosicao(), mapper.paraResumo(m, fav));
    }

    public void removerItem(Long usuarioId, Long id, Long itemId) {
        Playlist p = paraEscrita(usuarioId, id);
        boolean removido = p.getItens().removeIf(i -> i.getId().equals(itemId));
        if (!removido) {
            throw new NaoEncontradoException("Item não encontrado.");
        }
        int pos = 0;
        for (PlaylistItem i : p.getItens()) {
            i.setPosicao(pos++);
        }
    }

    public PlaylistDetalhe reordenar(Long usuarioId, Long id, List<Long> itemIds) {
        Playlist p = paraEscrita(usuarioId, id);
        Set<Long> atuais = p.getItens().stream().map(PlaylistItem::getId).collect(Collectors.toSet());
        if (itemIds.size() != atuais.size() || !atuais.equals(new HashSet<>(itemIds))) {
            throw new IllegalArgumentException("A nova ordem precisa conter todas as músicas da playlist.");
        }
        Map<Long, PlaylistItem> porId = p.getItens().stream()
                .collect(Collectors.toMap(PlaylistItem::getId, Function.identity()));
        for (int i = 0; i < itemIds.size(); i++) {
            porId.get(itemIds.get(i)).setPosicao(i);
        }
        return detalhe(p, usuarioId);
    }

    @Transactional(readOnly = true)
    public Pagina<PlaylistResumo> buscarPublicas(String q, int page) {
        String termo = q == null ? "" : q.trim().toLowerCase();
        return Pagina.de(playlists.buscarPublicas(termo, PageRequest.of(Math.max(page, 0), TAMANHO_PAGINA)),
                Function.identity());
    }

    /**
     * Sem transação de propósito (como em FavoritoService): a inserção é commitada sozinha, e a violação da chave
     * única de um insert concorrente é engolida aqui sem marcar uma transação externa como rollback-only.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void favoritar(Long usuarioId, Long id) {
        Playlist p = playlists.findById(id).orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADA));
        if (ehDono(p, usuarioId)) {
            throw new IllegalArgumentException("Você não pode favoritar a própria playlist.");
        }
        if (!p.isPublica()) {
            throw new NaoEncontradoException(NAO_ENCONTRADA);
        }
        if (playlistsFavoritas.existsByUsuarioIdAndPlaylistId(usuarioId, id)) {
            return;
        }
        PlaylistFavorita f = new PlaylistFavorita();
        f.setUsuario(usuarios.getReferenceById(usuarioId));
        f.setPlaylist(p);
        try {
            playlistsFavoritas.saveAndFlush(f);
        }
        catch (DataIntegrityViolationException e) {
            if (!playlistsFavoritas.existsByUsuarioIdAndPlaylistId(usuarioId, id)) {
                throw e;
            }
        }
    }

    public void desfavoritar(Long usuarioId, Long id) {
        playlistsFavoritas.remover(usuarioId, id);
    }

    @Transactional(readOnly = true)
    public List<PlaylistResumo> favoritas(Long usuarioId) {
        return playlistsFavoritas.resumosDoUsuario(usuarioId);
    }

    /** Trava a linha da playlist até o fim da transação, para que escritas concorrentes não corram. */
    private Playlist paraEscrita(Long usuarioId, Long id) {
        Playlist p = playlists.travarPorId(id).orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADA));
        if (!ehDono(p, usuarioId)) {
            if (!p.isPublica()) {
                throw new NaoEncontradoException(NAO_ENCONTRADA);
            }
            throw new ProibidoException("Só o dono pode mudar esta playlist.");
        }
        return p;
    }

    private boolean ehDono(Playlist p, Long usuarioId) {
        return usuarioId != null && usuarioId.equals(p.getDono().getId());
    }

    private void aplicar(Playlist p, PlaylistRequest req) {
        p.setNome(req.nome().trim());
        p.setDescricao(req.descricao());
        if (req.publica() != null) {
            p.setPublica(req.publica());
        }
    }

    private PlaylistDetalhe detalhe(Playlist p, Long usuarioId) {
        List<PlaylistItem> ordenados = p.getItens().stream()
                .sorted(Comparator.comparingInt(PlaylistItem::getPosicao)).toList();
        Set<Long> favs = usuarioId == null || ordenados.isEmpty() ? Set.of()
                : favoritos.idsFavoritas(usuarioId, ordenados.stream().map(i -> i.getMusica().getId()).toList());
        List<PlaylistItemResponse> itens = ordenados.stream()
                .map(i -> new PlaylistItemResponse(i.getId(), i.getPosicao(), mapper.paraResumo(i.getMusica(),
                        usuarioId == null ? null : favs.contains(i.getMusica().getId()))))
                .toList();
        Usuario dono = p.getDono();
        boolean souDono = ehDono(p, usuarioId);
        Boolean favorita = souDono || usuarioId == null ? null
                : playlistsFavoritas.existsByUsuarioIdAndPlaylistId(usuarioId, p.getId());
        return new PlaylistDetalhe(p.getId(), p.getNome(), p.getDescricao(), p.isPublica(),
                new PublicadorResumo(dono.getUsername(), dono.getNomeExibicao()), souDono, itens, favorita);
    }
}
