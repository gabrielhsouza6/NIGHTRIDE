package com.projeto.musica.controller;

import org.springframework.security.oauth2.jwt.Jwt;

public final class Autenticacao {

    private Autenticacao() {
    }

    /** Id do usuário do token, ou null em rota pública chamada sem token. */
    public static Long idDe(Jwt jwt) {
        return jwt == null ? null : Long.valueOf(jwt.getSubject());
    }
}
