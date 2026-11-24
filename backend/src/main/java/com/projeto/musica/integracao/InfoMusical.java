package com.projeto.musica.integracao;

import java.util.List;

/**
 * O que o Jamendo diz do som da faixa (bloco {@code musicinfo}), usado pela recomendação.
 *
 * @param etiquetas gêneros, clima ("energetic", "calm") e instrumentos, em minúsculas
 * @param andamento "verylow", "low", "medium", "high" ou "veryhigh"; nulo quando o Jamendo não informa
 * @param voz "vocal" ou "instrumental"; nulo quando o Jamendo não informa
 */
public record InfoMusical(List<String> etiquetas, String andamento, String voz) {

    public static final InfoMusical VAZIA = new InfoMusical(List.of(), null, null);
}
