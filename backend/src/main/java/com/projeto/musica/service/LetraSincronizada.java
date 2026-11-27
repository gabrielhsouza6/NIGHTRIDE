package com.projeto.musica.service;

import com.projeto.musica.exception.ArquivoInvalidoException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/** Utilidades para letra no formato LRC ("[01:23.45] verso"), com ou sem o tempo de cada palavra ("<01:23.80>palavra"). */
final class LetraSincronizada {

    private static final Pattern MARCAS = Pattern.compile("^(\\s*\\[[^\\]]*\\])+");

    private static final Pattern MARCA_PALAVRA = Pattern.compile("<\\d{1,3}:\\d{2}(?:\\.\\d+)?>");
    private static final Pattern LINHA = Pattern.compile("^\\[(\\d{1,3}):(\\d{2}(?:\\.\\d+)?)\\]\\s*(.*)$");
    private static final Pattern PALAVRA = Pattern.compile("^<(\\d{1,3}):(\\d{2}(?:\\.\\d+)?)>(\\S+)$");
    private static final Pattern ESPACOS = Pattern.compile("[\\s\\p{Z}\\uFEFF]+", Pattern.UNICODE_CHARACTER_CLASS);
    private static final String NAO_CONFERE = "Os tempos da letra não conferem com o texto.";
    private static final String TEMPO_INVALIDO = "Os tempos da letra estão fora de ordem ou passam do fim da música.";

    private LetraSincronizada() {
    }

    /** Tira as marcas de tempo e de metadados ("[ar:...]"), mantendo os versos; nulo quando não sobra texto. */
    static String semTempos(String lrc) {
        if (lrc == null) {
            return null;
        }
        String texto = lrc.lines()
                .map(linha -> MARCA_PALAVRA.matcher(MARCAS.matcher(linha).replaceFirst("")).replaceAll("").strip())
                .collect(Collectors.joining("\n"))
                .replaceAll("\n{3,}", "\n\n")
                .strip();
        return texto.isEmpty() ? null : texto;
    }

    /**
     * Confere a letra com tempo por palavra ("[mm:ss.xx] <mm:ss.xx>palavra ...") contra o texto da letra: cada linha
     * começa com a marca de linha, cada palavra tem a sua marca, os tempos nunca andam para trás nem passam da
     * duração (com 1 s de folga) e as palavras são exatamente as do texto.
     */
    static void validarParaLetra(String lrc, String letra, int duracaoSegundos) {
        if (letra == null) {
            throw new ArquivoInvalidoException("letra", NAO_CONFERE);
        }
        List<String> palavras = new ArrayList<>();
        double anterior = 0;
        for (String linha : lrc.lines().map(String::strip).filter(l -> !l.isEmpty()).toList()) {
            Matcher m = LINHA.matcher(linha);
            if (!m.matches()) {
                throw new ArquivoInvalidoException("letra", NAO_CONFERE);
            }
            anterior = conferirTempo(m.group(1), m.group(2), anterior, duracaoSegundos);
            String resto = m.group(3).strip();
            if (resto.isEmpty()) {
                throw new ArquivoInvalidoException("letra", NAO_CONFERE);
            }
            for (String token : palavrasDe(resto)) {
                Matcher p = PALAVRA.matcher(token);
                if (!p.matches()) {
                    throw new ArquivoInvalidoException("letra", NAO_CONFERE);
                }
                anterior = conferirTempo(p.group(1), p.group(2), anterior, duracaoSegundos);
                palavras.add(p.group(3));
            }
        }
        List<String> esperadas = palavrasDe(letra);
        if (!palavras.equals(esperadas)) {
            throw new ArquivoInvalidoException("letra", NAO_CONFERE);
        }
    }

    private static List<String> palavrasDe(String texto) {
        return ESPACOS.splitAsStream(texto).filter(p -> !p.isEmpty()).toList();
    }

    private static double conferirTempo(String minutos, String segundos, double anterior, int duracaoSegundos) {
        double t = Integer.parseInt(minutos) * 60 + Double.parseDouble(segundos);
        if (t < anterior || t > duracaoSegundos + 1) {
            throw new ArquivoInvalidoException("letra", TEMPO_INVALIDO);
        }
        return t;
    }
}
