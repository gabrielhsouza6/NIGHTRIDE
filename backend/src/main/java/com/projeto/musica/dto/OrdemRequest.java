package com.projeto.musica.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;

public record OrdemRequest(@NotNull(message = "Informe a nova ordem.") List<Long> itemIds) {
}
