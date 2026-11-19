package com.projeto.musica.dto;

import java.util.List;

public record SecaoJamendo(List<MusicaResumo> itens, int pagina, boolean temMais) {
}
