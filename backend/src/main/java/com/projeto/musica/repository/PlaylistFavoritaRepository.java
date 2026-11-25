package com.projeto.musica.repository;

import com.projeto.musica.dto.PlaylistResumo;
import com.projeto.musica.model.PlaylistFavorita;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PlaylistFavoritaRepository extends JpaRepository<PlaylistFavorita, Long> {

    boolean existsByUsuarioIdAndPlaylistId(Long usuarioId, Long playlistId);

    /** Só as que seguem públicas; a favoritação é mantida quando o dono torna a playlist privada. */
    @Query("select new com.projeto.musica.dto.PlaylistResumo(p.id, p.nome, p.publica, p.dono.username, "
            + "cast(size(p.itens) as int)) from PlaylistFavorita f join f.playlist p "
            + "where f.usuario.id = :usuarioId and p.publica = true order by f.criadoEm desc, f.id desc")
    List<PlaylistResumo> resumosDoUsuario(@Param("usuarioId") Long usuarioId);

    @Modifying(flushAutomatically = true)
    @Query("delete from PlaylistFavorita f where f.usuario.id = :usuarioId and f.playlist.id = :playlistId")
    void remover(@Param("usuarioId") Long usuarioId, @Param("playlistId") Long playlistId);

    @Modifying(flushAutomatically = true)
    @Query("delete from PlaylistFavorita f where f.playlist.id = :playlistId")
    void deleteByPlaylistId(@Param("playlistId") Long playlistId);
}
