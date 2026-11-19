package com.projeto.musica.repository;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.OrdemBusca;
import java.util.List;

public interface MusicaRepositoryCustom {

    /**
     * Músicas PUBLICADAS cujo título ou artista contém {@code termo} (minúsculas; "" não filtra),
     * do gênero pedido (nulo não filtra), na {@code ordem}, a partir de {@code deslocamento}.
     */
    List<Musica> buscarPublicadas(String termo, Genero genero, OrdemBusca ordem, int deslocamento, int limite);
}
