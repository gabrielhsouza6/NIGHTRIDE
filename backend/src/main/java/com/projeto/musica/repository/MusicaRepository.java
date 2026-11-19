package com.projeto.musica.repository;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MusicaRepository extends JpaRepository<Musica, Long> {
    Optional<Musica> findByOrigemAndIdExterno(Origem origem, String idExterno);

    @Query("""
            select m from Musica m
            where m.origem = com.projeto.musica.model.Origem.PUBLICADA
              and (lower(m.titulo) like concat('%', :termo, '%')
                   or lower(m.artista) like concat('%', :termo, '%'))
            order by m.titulo
            """)
    Page<Musica> buscarPublicadasPorTermo(@Param("termo") String termo, Pageable p);

    @Query("""
            select m from Musica m
            where m.origem = com.projeto.musica.model.Origem.PUBLICADA
              and (lower(m.titulo) like concat('%', :termo, '%')
                   or lower(m.artista) like concat('%', :termo, '%'))
              and m.genero = :genero
            order by m.titulo
            """)
    Page<Musica> buscarPublicadasPorTermoEGenero(@Param("termo") String termo, @Param("genero") Genero genero,
            Pageable p);

    /** Termo em minúsculas; "" não filtra por texto; genero nulo não filtra por gênero. */
    default Page<Musica> buscarPublicadas(String termo, Genero genero, Pageable p) {
        String t = termo == null ? "" : termo;
        return genero == null ? buscarPublicadasPorTermo(t, p) : buscarPublicadasPorTermoEGenero(t, genero, p);
    }
}
