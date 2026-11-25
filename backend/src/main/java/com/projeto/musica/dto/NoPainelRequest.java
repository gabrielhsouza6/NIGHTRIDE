package com.projeto.musica.dto;

import jakarta.validation.constraints.NotNull;

public record NoPainelRequest(@NotNull(message = "Informe se a música conta no painel.") Boolean noPainel) {
}
