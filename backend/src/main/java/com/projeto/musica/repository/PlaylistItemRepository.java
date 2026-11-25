package com.projeto.musica.repository;

import com.projeto.musica.model.PlaylistItem;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PlaylistItemRepository extends JpaRepository<PlaylistItem, Long> {

    /** Pares [id da música, playlists distintas]; música fora de playlists não aparece. */
    @Query("select i.musica.id, count(distinct i.playlist.id) from PlaylistItem i "
            + "where i.musica.id in :ids group by i.musica.id")
    List<Object[]> contagensPorMusica(@Param("ids") Collection<Long> ids);

    /** Playlists distintas que contêm ao menos uma das músicas. */
    @Query("select count(distinct i.playlist.id) from PlaylistItem i where i.musica.id in :ids")
    long playlistsDistintas(@Param("ids") Collection<Long> ids);

    @Modifying(flushAutomatically = true)
    @Query("delete from PlaylistItem i where i.musica.id = :musicaId")
    void deleteByMusicaId(@Param("musicaId") Long musicaId);
}
