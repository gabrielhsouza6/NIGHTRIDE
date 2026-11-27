package com.projeto.musica.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.projeto.musica.model.Genero;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record MusicaDadosRequest(
        @NotBlank(message = "Informe o título.") @Size(max = 120, message = "Use até 120 caracteres.") String titulo,
        @Size(max = 120, message = "Use até 120 caracteres.") String artista,
        @NotNull(message = "Escolha um gênero.") Genero genero,
        @Size(max = 20000, message = "A letra pode ter até 20.000 caracteres.") String letra,
        @Size(max = 60000, message = "Os tempos da letra podem ter até 60.000 caracteres.") String letraSincronizada,
        Boolean permiteDownload,
        @NotNull(message = "Informe a duração.")
        @Min(value = 1, message = "A duração deve ser de pelo menos 1 segundo.")
        @Max(value = 1800, message = "A duração máxima é de 30 minutos.") Integer duracaoSegundos,
        @JsonSetter(nulls = Nulls.AS_EMPTY) boolean removerCapa) {
}
