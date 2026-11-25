package com.projeto.musica.dto;

import java.time.Instant;

public record PainelMusica(Long id, String titulo, boolean noPainel, long reproducoes, long minutosOuvidos,
                           long favoritos, long emPlaylists, Instant publicadaEm) {
}
