package com.projeto.musica.repository;

import com.projeto.musica.model.Favorito;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FavoritoRepository extends JpaRepository<Favorito, Long> {

    @Query("select f.musica.id from Favorito f where f.usuario.id = :usuarioId and f.musica.id in :musicaIds")
    Set<Long> idsFavoritas(@Param("usuarioId") Long usuarioId, @Param("musicaIds") Collection<Long> musicaIds);

    Optional<Favorito> findByUsuarioIdAndMusicaId(Long usuarioId, Long musicaId);

    /** Mais recente primeiro; id desempata quando criadoEm empata no mesmo instante. */
    @EntityGraph(attributePaths = "musica")
    @Query(value = "select f from Favorito f where f.usuario.id = :usuarioId order by f.criadoEm desc, f.id desc",
            countQuery = "select count(f) from Favorito f where f.usuario.id = :usuarioId")
    Page<Favorito> findByUsuarioIdOrderByCriadoEmDesc(@Param("usuarioId") Long usuarioId, Pageable p);

    /** Pares [id da música, favoritos]; música sem favorito não aparece. */
    @Query("select f.musica.id, count(f) from Favorito f where f.musica.id in :ids group by f.musica.id")
    List<Object[]> contagensPorMusica(@Param("ids") Collection<Long> ids);

    @Modifying(flushAutomatically = true)
    @Query("delete from Favorito f where f.musica.id = :musicaId")
    void deleteByMusicaId(@Param("musicaId") Long musicaId);
}
