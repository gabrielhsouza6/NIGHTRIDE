package com.projeto.musica.dto;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Origem;

public record MusicaDetalhe(Long id, String titulo, String artista, Genero genero, Integer duracaoSegundos,
        String capaUrl, Origem origem, Boolean favorita, PublicadorResumo publicador, String licencaUrl,
        String licencaNome, boolean permiteDownload, boolean podeBaixar, boolean temCapa, boolean temVideo,
        Boolean temLetra, boolean souPublicador) {
}
