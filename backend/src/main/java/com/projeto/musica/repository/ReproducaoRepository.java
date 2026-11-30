package com.projeto.musica.repository;

import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Reproducao;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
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

    /** Músicas que o usuário tocou desde {@code desde} (a recomendação não as repete logo). */
    @Query("select distinct r.musica.id from Reproducao r where r.usuario.id = :u and r.tocadaEm >= :desde")
    List<Long> tocadasDesde(@Param("u") Long usuarioId, @Param("desde") Instant desde);

    /**
     * "Quem ouviu estas também ouviu": pares [id da música, quantos outros ouvintes] entre as músicas tocadas por
     * quem tocou alguma das sementes. O próprio usuário e as sementes ficam de fora.
     */
    @Query("""
            select r2.musica.id, count(distinct r2.usuario.id) from Reproducao r1, Reproducao r2
            where r1.musica.id in :sementes and r2.usuario = r1.usuario and r1.usuario.id <> :u
              and r2.musica.id not in :sementes
            group by r2.musica.id
            """)
    List<Object[]> coescuta(@Param("sementes") Collection<Long> sementes, @Param("u") Long usuarioId);

    /** Pares [id da música, total de reproduções]; música nunca tocada não aparece. */
    @Query("select r.musica.id, count(r) from Reproducao r where r.musica.id in :ids group by r.musica.id")
    List<Object[]> contagens(@Param("ids") Collection<Long> ids);

    /**
     * Trios [id da música, reproduções, completas]; música nunca tocada não aparece. Não conta as reproduções do
     * próprio autor ({@code autor}).
     */
    @Query("select r.musica.id, count(r), sum(case when r.completa = true then 1 else 0 end) "
            + "from Reproducao r where r.musica.id in :ids and r.usuario.id <> :autor group by r.musica.id")
    List<Object[]> contagensPainel(@Param("ids") Collection<Long> ids, @Param("autor") Long autorId);

    /**
     * Instantes das reproduções das músicas desde {@code desde}; quem chama agrupa por dia. Não inclui as
     * reproduções do próprio autor ({@code autor}).
     */
    @Query("select r.tocadaEm from Reproducao r "
            + "where r.musica.id in :ids and r.tocadaEm >= :desde and r.usuario.id <> :autor")
    List<Instant> instantesDesde(@Param("ids") Collection<Long> ids, @Param("desde") Instant desde,
            @Param("autor") Long autorId);

    Optional<Reproducao> findByIdAndUsuarioId(Long id, Long usuarioId);

    @Modifying(flushAutomatically = true)
    @Query("delete from Reproducao r where r.musica.id = :musicaId")
    void deleteByMusicaId(@Param("musicaId") Long musicaId);
}
