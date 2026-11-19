package com.projeto.musica.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PlaylistRequest(
        @NotBlank(message = "Dê um nome à playlist.") @Size(max = 80, message = "Use até 80 caracteres.") String nome,
        @Size(max = 300, message = "Use até 300 caracteres.") String descricao,
        Boolean publica) {
}
