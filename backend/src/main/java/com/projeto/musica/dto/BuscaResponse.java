package com.projeto.musica.dto;

import java.util.List;

/**
 * Uma lista só, publicadas e Jamendo intercaladas na ordem pedida.
 * {@code proximoLocal} e {@code proximoJamendo} dizem de onde cada fonte continua no "Mostrar mais".
 */
public record BuscaResponse(
        List<MusicaResumo> itens,
        int proximoLocal,
        int proximoJamendo,
        boolean temMais,
        boolean externoIndisponivel) {
}
