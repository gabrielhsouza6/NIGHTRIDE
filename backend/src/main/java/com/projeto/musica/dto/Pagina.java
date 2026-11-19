package com.projeto.musica.dto;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

public record Pagina<T>(List<T> conteudo, int pagina, int totalPaginas, long totalItens) {

    public static <E, T> Pagina<T> de(Page<E> page, Function<E, T> mapa) {
        return new Pagina<>(page.getContent().stream().map(mapa).toList(), page.getNumber(),
                page.getTotalPages(), page.getTotalElements());
    }
}
