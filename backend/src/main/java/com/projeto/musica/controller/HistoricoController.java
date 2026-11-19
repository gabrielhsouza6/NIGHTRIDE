package com.projeto.musica.controller;

import com.projeto.musica.dto.MusicaResumo;
import com.projeto.musica.dto.Pagina;
import com.projeto.musica.service.ReproducaoService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/historico")
@RequiredArgsConstructor
public class HistoricoController {

    private final ReproducaoService reproducoes;

    @GetMapping
    public Pagina<MusicaResumo> historico(@RequestParam(defaultValue = "0") int page,
                                          @AuthenticationPrincipal Jwt jwt) {
        return reproducoes.historico(Autenticacao.idDe(jwt), page);
    }
}
