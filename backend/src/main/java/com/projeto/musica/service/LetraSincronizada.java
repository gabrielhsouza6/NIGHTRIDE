package com.projeto.musica.service;

import java.util.regex.Pattern;
import java.util.stream.Collectors;

/** Utilidades para letra no formato LRC ("[01:23.45] verso"). */
final class LetraSincronizada {

    private static final Pattern MARCAS = Pattern.compile("^(\\s*\\[[^\\]]*\\])+");

    private LetraSincronizada() {
    }

    /** Tira as marcas de tempo e de metadados ("[ar:...]"), mantendo os versos; nulo quando não sobra texto. */
    static String semTempos(String lrc) {
        if (lrc == null) {
            return null;
        }
        String texto = lrc.lines()
                .map(linha -> MARCAS.matcher(linha).replaceFirst("").strip())
                .collect(Collectors.joining("\n"))
                .replaceAll("\n{3,}", "\n\n")
                .strip();
        return texto.isEmpty() ? null : texto;
    }
}
