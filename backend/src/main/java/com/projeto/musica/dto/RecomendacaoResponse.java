package com.projeto.musica.dto;

import java.util.List;

/** Músicas sugeridas para continuar a fila. {@code externoIndisponivel}: o Jamendo não respondeu, só o acervo local. */
public record RecomendacaoResponse(List<MusicaResumo> musicas, boolean externoIndisponivel) {
}
