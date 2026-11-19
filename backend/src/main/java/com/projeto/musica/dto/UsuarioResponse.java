package com.projeto.musica.dto;

import com.projeto.musica.model.Instrumento;

public record UsuarioResponse(Long id, String username, String nomeExibicao, Instrumento instrumentoPrincipal) {
}
