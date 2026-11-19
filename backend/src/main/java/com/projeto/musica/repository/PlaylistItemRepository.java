package com.projeto.musica.repository;

import com.projeto.musica.model.PlaylistItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PlaylistItemRepository extends JpaRepository<PlaylistItem, Long> {

    @Modifying(flushAutomatically = true)
    @Query("delete from PlaylistItem i where i.musica.id = :musicaId")
    void deleteByMusicaId(@Param("musicaId") Long musicaId);
}
