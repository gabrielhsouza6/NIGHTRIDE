package com.projeto.musica.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class AppPropertiesTest {

	private final ApplicationContextRunner contexto = new ApplicationContextRunner()
			.withUserConfiguration(Configuracao.class)
			.withPropertyValues(
					"app.jamendo.client-id=teste",
					"app.jamendo.base-url=https://api.jamendo.com/v3.0",
					"app.storage.dir=./storage",
					"app.cors.origens=http://localhost:5173",
					"app.jwt.expiracao-horas=24");

	@Test
	void seguredoComTamanhoMinimoSobe() {
		contexto.withPropertyValues("app.jwt.secret=segredo-de-teste-com-mais-de-32-caracteres")
				.run(ctx -> assertThat(ctx).hasNotFailed());
	}

	@Test
	void seguredoCurtoImpedeSubir() {
		contexto.withPropertyValues("app.jwt.secret=curta")
				.run(ctx -> {
					assertThat(ctx).hasFailed();
					assertThat(ctx.getStartupFailure()).hasStackTraceContaining("32 caracteres");
				});
	}

	@Test
	void segredoAusenteImpedeSubir() {
		contexto.run(ctx -> assertThat(ctx).hasFailed());
	}

	@EnableConfigurationProperties(AppProperties.class)
	static class Configuracao {
	}

}
