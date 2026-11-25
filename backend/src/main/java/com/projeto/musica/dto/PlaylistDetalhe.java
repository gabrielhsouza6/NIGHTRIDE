package com.projeto.musica.dto;

import java.util.List;

public record PlaylistDetalhe(Long id, String nome, String descricao, boolean publica, PublicadorResumo dono,
                              boolean souDono, List<PlaylistItemResponse> itens, Boolean favorita) {
}
