package com.projeto.musica.repository;

import com.projeto.musica.dto.PlaylistResumo;
import com.projeto.musica.model.Playlist;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PlaylistRepository extends JpaRepository<Playlist, Long> {

    @Query("select new com.projeto.musica.dto.PlaylistResumo(p.id, p.nome, p.publica, p.dono.username, "
            + "cast(size(p.itens) as int)) from Playlist p where p.dono.id = :donoId "
            + "order by p.criadoEm desc, p.id desc")
    List<PlaylistResumo> resumosDoDono(@Param("donoId") Long donoId);

    /**
     * Playlists públicas cujo nome casa com o padrão LIKE já escapado (% e _ literais).
     * Quem chama deve usar {@link #buscarPublicas}, que faz o escape.
     */
    @Query(value = "select new com.projeto.musica.dto.PlaylistResumo(p.id, p.nome, p.publica, p.dono.username, "
            + "cast(size(p.itens) as int)) from Playlist p where p.publica = true "
            + "and lower(p.nome) like :padrao escape '\\' order by p.criadoEm desc, p.id desc",
            countQuery = "select count(p) from Playlist p where p.publica = true "
                    + "and lower(p.nome) like :padrao escape '\\'")
    Page<PlaylistResumo> buscarPublicasPorPadrao(@Param("padrao") String padrao, Pageable pageable);

    /** Nomes que contêm o termo (já em minúsculas); % e _ do termo casam literalmente. */
    default Page<PlaylistResumo> buscarPublicas(String termo, Pageable pageable) {
        return buscarPublicasPorPadrao("%" + Like.escapar(termo) + "%", pageable);
    }

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Playlist p where p.id = :id")
    Optional<Playlist> travarPorId(@Param("id") Long id);
}
