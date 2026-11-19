package com.projeto.musica.model;

import lombok.Getter;

@Getter
public enum Instrumento {
    VIOLAO("Violão"), GUITARRA("Guitarra"), BAIXO("Baixo"), TECLADO("Teclado"),
    PIANO("Piano"), BATERIA("Bateria"), VOZ("Voz"), UKULELE("Ukulele"),
    CAVAQUINHO("Cavaquinho"), SAXOFONE("Saxofone"), FLAUTA("Flauta"), VIOLINO("Violino");

    private final String rotulo;

    Instrumento(String rotulo) {
        this.rotulo = rotulo;
    }
}
