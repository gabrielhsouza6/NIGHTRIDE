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
        if (tags == null || tags.isEmpty()) {
            return OUTRO;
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
