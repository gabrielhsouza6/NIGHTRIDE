package com.projeto.musica.model;

import java.util.List;
import lombok.Getter;

@Getter
public enum Genero {
    POP("Pop", "pop"), ROCK("Rock", "rock"), ELETRONICA("Eletrônica", "electronic"),
    HIPHOP("Hip hop", "hiphop"), JAZZ("Jazz", "jazz"), CLASSICA("Clássica", "classical"),
    FOLK("Folk", "folk"), METAL("Metal", "metal"), REGGAE("Reggae", "reggae"),
    BLUES("Blues", "blues"), SOUL("Soul", "soul"), LATINA("Latina", "latin"),
    AMBIENTE("Ambiente", "ambient"), TRILHA_SONORA("Trilha sonora", "soundtrack"),
    OUTRO("Outro", null);

    private final String rotulo;
    private final String tagJamendo;

    Genero(String rotulo, String tagJamendo) {
        this.rotulo = rotulo;
        this.tagJamendo = tagJamendo;
    }

    public static Genero daTagJamendo(List<String> tags) {
        return daTagJamendo(tags, null);
    }

    /**
     * Uma faixa do Jamendo costuma ter vários gêneros (["pop", "country", "rock"]). Numa busca por gênero, o
     * pedido vence se estiver na lista; senão, vale a primeira tag conhecida.
     */
    public static Genero daTagJamendo(List<String> tags, Genero preferido) {
        if (tags == null || tags.isEmpty()) {
            return OUTRO;
        }
        if (preferido != null && preferido.tagJamendo != null
                && tags.stream().anyMatch(t -> t != null && preferido.tagJamendo.equalsIgnoreCase(t.trim()))) {
            return preferido;
        }
        for (String tag : tags) {
            if (tag == null) {
                continue;
            }
            String t = tag.trim();
            for (Genero g : values()) {
                if (g.tagJamendo != null && g.tagJamendo.equalsIgnoreCase(t)) {
                    return g;
                }
            }
        }
        return OUTRO;
    }
}
