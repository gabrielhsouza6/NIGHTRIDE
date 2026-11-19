package com.projeto.musica.dto;

public record BuscaResponse(Pagina<MusicaResumo> publicadas, SecaoJamendo jamendo, boolean externoIndisponivel) {
}
