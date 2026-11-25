package com.projeto.musica.controller;

import com.projeto.musica.dto.AdicionarMusicaRequest;
import com.projeto.musica.dto.OrdemRequest;
import com.projeto.musica.dto.Pagina;
import com.projeto.musica.dto.PlaylistDetalhe;
import com.projeto.musica.dto.PlaylistItemResponse;
import com.projeto.musica.dto.PlaylistRequest;
import com.projeto.musica.dto.PlaylistResumo;
import com.projeto.musica.service.PlaylistService;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/playlists")
@RequiredArgsConstructor
public class PlaylistController {

    private final PlaylistService playlists;

    @GetMapping("/minhas")
    public List<PlaylistResumo> minhas(@AuthenticationPrincipal Jwt jwt) {
        return playlists.minhas(Autenticacao.idDe(jwt));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PlaylistDetalhe criar(@Valid @RequestBody PlaylistRequest req, @AuthenticationPrincipal Jwt jwt) {
        return playlists.criar(Autenticacao.idDe(jwt), req);
    }

    @GetMapping("/favoritas")
    public List<PlaylistResumo> favoritas(@AuthenticationPrincipal Jwt jwt) {
        return playlists.favoritas(Autenticacao.idDe(jwt));
    }

    @PutMapping("/{id}/favorita")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void favoritar(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        playlists.favoritar(Autenticacao.idDe(jwt), id);
    }

    @DeleteMapping("/{id}/favorita")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desfavoritar(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        playlists.desfavoritar(Autenticacao.idDe(jwt), id);
    }

    @GetMapping("/busca")
    public Pagina<PlaylistResumo> busca(@RequestParam(defaultValue = "") String q,
                                        @RequestParam(defaultValue = "0") int page) {
        return playlists.buscarPublicas(q, page);
    }

    @GetMapping("/{id}")
    public PlaylistDetalhe ver(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        return playlists.ver(Autenticacao.idDe(jwt), id);
    }

    @PutMapping("/{id}")
    public PlaylistDetalhe editar(@PathVariable Long id, @Valid @RequestBody PlaylistRequest req,
                                  @AuthenticationPrincipal Jwt jwt) {
        return playlists.editar(Autenticacao.idDe(jwt), id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void apagar(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        playlists.apagar(Autenticacao.idDe(jwt), id);
    }

    @PostMapping("/{id}/musicas")
    @ResponseStatus(HttpStatus.CREATED)
    public PlaylistItemResponse adicionar(@PathVariable Long id, @Valid @RequestBody AdicionarMusicaRequest req,
                                          @AuthenticationPrincipal Jwt jwt) {
        return playlists.adicionar(Autenticacao.idDe(jwt), id, req.musicaId());
    }

    @DeleteMapping("/{id}/itens/{itemId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removerItem(@PathVariable Long id, @PathVariable Long itemId, @AuthenticationPrincipal Jwt jwt) {
        playlists.removerItem(Autenticacao.idDe(jwt), id, itemId);
    }

    @PutMapping("/{id}/ordem")
    public PlaylistDetalhe reordenar(@PathVariable Long id, @Valid @RequestBody OrdemRequest req,
                                     @AuthenticationPrincipal Jwt jwt) {
        return playlists.reordenar(Autenticacao.idDe(jwt), id, req.itemIds());
    }
}
