package com.projeto.musica.dto;

import java.time.Instant;

public record TokenGerado(String token, Instant expiraEm) {
}
