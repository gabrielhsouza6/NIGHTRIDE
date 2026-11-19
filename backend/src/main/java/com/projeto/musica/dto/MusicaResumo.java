package com.projeto.musica.dto;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Origem;

public record MusicaResumo(Long id, String titulo, String artista, Genero genero, Integer duracaoSegundos,
        String capaUrl, Origem origem, Boolean favorita) {
}
