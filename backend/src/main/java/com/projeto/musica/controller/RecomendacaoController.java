package com.projeto.musica.controller;

import com.projeto.musica.dto.RecomendacaoResponse;
import com.projeto.musica.service.RecomendacaoService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/recomendacoes")
@RequiredArgsConstructor
public class RecomendacaoController {

    /** Teto de ids por parâmetro: uma fila maior que isto não é de uma pessoa ouvindo. */
    private static final int MAX_IDS = 500;

    private final RecomendacaoService recomendacoes;

    /**
     * Músicas para continuar a fila. {@code sementes}: as tocadas na fila, em ordem (a mais recente por último);
     * {@code excluir}: as que já estão na fila. Ex.: {@code ?sementes=4,9,12&excluir=4,9,12,15&quantidade=5}.
     */
    @GetMapping("/continuacao")
    public RecomendacaoResponse continuacao(@RequestParam(defaultValue = "") List<Long> sementes,
                                           @RequestParam(defaultValue = "") List<Long> excluir,
                                           @RequestParam(defaultValue = "5") int quantidade,
                                           @AuthenticationPrincipal Jwt jwt) {
        if (sementes.size() > MAX_IDS || excluir.size() > MAX_IDS) {
            throw new IllegalArgumentException("Fila longa demais para recomendar.");
        }
        return recomendacoes.continuar(Autenticacao.idDe(jwt), sementes, excluir, quantidade);
    }
}
