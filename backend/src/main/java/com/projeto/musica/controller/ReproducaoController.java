package com.projeto.musica.controller;

import com.projeto.musica.service.ReproducaoService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reproducoes")
@RequiredArgsConstructor
public class ReproducaoController {

    private final ReproducaoService reproducoes;

    @PutMapping("/{id}/completa")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcarCompleta(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        reproducoes.marcarCompleta(Autenticacao.idDe(jwt), id);
    }
}
