package com.projeto.musica.dto;

import com.projeto.musica.model.LetraOrigem;

/** {@code sincronizada}: a mesma letra com tempos (formato LRC), quando existe; serve para destacar o verso cantado. */
public record LetraResponse(String letra, LetraOrigem origem, String sincronizada) {
}
