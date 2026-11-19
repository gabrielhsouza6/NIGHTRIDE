package com.projeto.musica.controller;

import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.Pagina;
import com.projeto.musica.service.FavoritoService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/favoritos")
@RequiredArgsConstructor
public class FavoritoController {

    private final FavoritoService favoritos;

    @PutMapping("/{musicaId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void favoritar(@PathVariable Long musicaId, @AuthenticationPrincipal Jwt jwt) {
        favoritos.favoritar(Autenticacao.idDe(jwt), musicaId);
    }

    @DeleteMapping("/{musicaId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desfavoritar(@PathVariable Long musicaId, @AuthenticationPrincipal Jwt jwt) {
        favoritos.desfavoritar(Autenticacao.idDe(jwt), musicaId);
    }

    @GetMapping
    public Pagina<MusicaResumo> listar(@RequestParam(defaultValue = "0") int page,
                                       @AuthenticationPrincipal Jwt jwt) {
        return favoritos.listar(Autenticacao.idDe(jwt), page);
    }
}
