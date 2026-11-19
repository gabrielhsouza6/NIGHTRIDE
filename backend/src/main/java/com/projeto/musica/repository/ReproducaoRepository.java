package com.projeto.musica.repository;

import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Reproducao;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReproducaoRepository extends JpaRepository<Reproducao, Long> {

    @Query(value = """
            select m from Musica m
            where exists (select 1 from Reproducao r where r.musica = m)
            order by (select count(r2) from Reproducao r2 where r2.musica = m) desc, m.id
            """,
            countQuery = "select count(m) from Musica m where exists (select 1 from Reproducao r where r.musica = m)")
    Page<Musica> maisTocadas(Pageable p);

    @Query(value = """
            select m from Musica m
            where exists (select 1 from Reproducao r where r.musica = m and r.usuario.id = :u)
            order by (select max(r2.tocadaEm) from Reproducao r2 where r2.musica = m and r2.usuario.id = :u) desc, m.id
            """,
            countQuery = "select count(m) from Musica m where exists "
                    + "(select 1 from Reproducao r where r.musica = m and r.usuario.id = :u)")
    Page<Musica> historico(@Param("u") Long usuarioId, Pageable p);

    /** Pares [id da música, total de reproduções]; música nunca tocada não aparece. */
    @Query("select r.musica.id, count(r) from Reproducao r where r.musica.id in :ids group by r.musica.id")
    List<Object[]> contagens(@Param("ids") Collection<Long> ids);

    @Modifying(flushAutomatically = true)
    @Query("delete from Reproducao r where r.musica.id = :musicaId")
    void deleteByMusicaId(@Param("musicaId") Long musicaId);
}
