package com.projeto.musica.dto;

import java.util.List;

public record PainelResponse(long totalReproducoes, long minutosOuvidos, long totalFavoritos, long totalEmPlaylists,
                             List<ReproducoesDia> reproducoesPorDia, List<PainelMusica> musicas) {
}
