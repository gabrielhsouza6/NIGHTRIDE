package com.projeto.musica.integracao;

/** Letra do LRCLIB: o texto e, quando existe, a versão com tempos (LRC). Um dos dois pode ser nulo. */
public record LetraLrclib(String texto, String sincronizada) {
}
