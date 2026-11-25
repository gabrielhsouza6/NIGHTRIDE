package com.projeto.musica.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegistroRequest(
        @NotBlank(message = "Informe seu nome.") @Size(max = 60, message = "Use até 60 caracteres.") String nomeExibicao,
        @NotBlank(message = "Escolha um nome de usuário.") @Pattern(regexp = "^[A-Za-z0-9_.]{3,30}$",
                message = "Use de 3 a 30 caracteres: letras, números, _ ou .") String username,
        @NotBlank(message = "Informe um e-mail válido.") @Email(message = "Informe um e-mail válido.") String email,
        @NotBlank(message = "Escolha uma senha.") @Size(min = 8, max = 72, message = "A senha precisa ter de 8 a 72 caracteres.") @MaxBytes(value = 72, message = "A senha passa do limite. Use uma senha mais curta ou com menos acentos.") String senha) {
}
