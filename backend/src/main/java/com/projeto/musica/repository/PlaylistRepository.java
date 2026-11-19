package com.projeto.musica.repository;

import com.projeto.musica.dto.PlaylistResumo;
import com.projeto.musica.model.Playlist;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PlaylistRepository extends JpaRepository<Playlist, Long> {

    @Query("select new com.projeto.musica.dto.PlaylistResumo(p.id, p.nome, p.publica, p.dono.username, "
            + "cast(size(p.itens) as int)) from Playlist p where p.dono.id = :donoId "
            + "order by p.criadoEm desc, p.id desc")
    List<PlaylistResumo> resumosDoDono(@Param("donoId") Long donoId);

    @Query(value = "select new com.projeto.musica.dto.PlaylistResumo(p.id, p.nome, p.publica, p.dono.username, "
            + "cast(size(p.itens) as int)) from Playlist p where p.publica = true "
            + "and lower(p.nome) like concat('%', :q, '%') order by p.criadoEm desc, p.id desc",
            countQuery = "select count(p) from Playlist p where p.publica = true "
                    + "and lower(p.nome) like concat('%', :q, '%')")
    Page<PlaylistResumo> buscarPublicas(@Param("q") String q, Pageable pageable);
}
