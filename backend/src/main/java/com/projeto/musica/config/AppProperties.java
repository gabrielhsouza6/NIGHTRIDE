package com.projeto.musica.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("app")
public record AppProperties(@NotNull @Valid Jwt jwt, Jamendo jamendo, Storage storage, Cors cors, Whisper whisper) {

	public record Jwt(
			@NotBlank(message = "JWT_SECRET é obrigatório.")
			@Size(min = 32, message = "JWT_SECRET precisa ter pelo menos 32 caracteres.")
			String secret,
			int expiracaoHoras) {
	}

	public record Jamendo(String clientId, String baseUrl) {
	}

	public record Storage(String dir) {
	}

	public record Whisper(String python, String modelo, String script) {
	}

	public record Cors(List<String> origens) {
	}

}
