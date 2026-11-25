package com.projeto.musica.controller;

import com.projeto.musica.dto.NoPainelRequest;
import com.projeto.musica.dto.PainelResponse;
import com.projeto.musica.service.PainelService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/painel")
@RequiredArgsConstructor
public class PainelController {

    private final PainelService painel;

    @GetMapping
    public PainelResponse painel(@AuthenticationPrincipal Jwt jwt) {
        return painel.painel(Autenticacao.idDe(jwt));
    }

    @PutMapping("/musicas/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void definirNoPainel(@PathVariable Long id, @Valid @RequestBody NoPainelRequest corpo,
                                @AuthenticationPrincipal Jwt jwt) {
        painel.definirNoPainel(Autenticacao.idDe(jwt), id, corpo.noPainel());
    }
}
