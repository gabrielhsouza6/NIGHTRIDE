package com.projeto.musica.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class SecurityConfigTest {

    @Test
    void chaveCurtaFalha() {
        assertThatThrownBy(() -> SecurityConfig.chaveJwt("curta"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("JWT_SECRET precisa ter pelo menos 32 caracteres.");
    }

    @Test
    void chaveNulaFalha() {
        assertThatThrownBy(() -> SecurityConfig.chaveJwt(null)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void chaveValidaFunciona() {
        assertThat(SecurityConfig.chaveJwt("x".repeat(32)).getAlgorithm()).isEqualTo("HmacSHA256");
    }
}
