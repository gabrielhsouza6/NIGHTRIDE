package com.projeto.musica.dto;

import jakarta.validation.constraints.NotNull;

public record AdicionarMusicaRequest(@NotNull(message = "Escolha uma música.") Long musicaId) {
}
