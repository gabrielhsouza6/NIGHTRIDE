package com.projeto.musica.service;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class LicencaCc {

    private static final Pattern PADRAO = Pattern.compile(
            "^https?://(?:www\\.)?creativecommons\\.org/licenses/([a-z-]+)/(\\d+(?:\\.\\d+)?)/?.*$");

    private LicencaCc() {
    }

    /** Converte a URL da licença Creative Commons no nome curto; fora do padrão devolve null. */
    public static String nome(String url) {
        if (url == null) {
            return null;
        }
        Matcher m = PADRAO.matcher(url.trim().toLowerCase(Locale.ROOT));
        if (!m.matches()) {
            return null;
        }
        return "CC " + m.group(1).toUpperCase(Locale.ROOT) + " " + m.group(2);
    }
}
