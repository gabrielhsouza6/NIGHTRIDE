package com.projeto.musica.repository;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.LetraOrigem;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.Origem;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface MusicaRepository extends JpaRepository<Musica, Long>, MusicaRepositoryCustom {
    Optional<Musica> findByOrigemAndIdExterno(Origem origem, String idExterno);

    /**
     * Candidatas da recomendação no acervo: dos gêneros ou dos artistas do perfil (artista já em minúsculas),
     * fora as excluídas. {@code excluir} nunca vazio (SQL não aceita "not in ()"): use um id impossível.
     */
    @Query("""
            select m from Musica m
            where (m.genero in :generos or lower(m.artista) in :artistas) and m.id not in :excluir
            order by m.id desc
            """)
    List<Musica> candidatasDoPerfil(@Param("generos") Collection<Genero> generos,
                                    @Param("artistas") Collection<String> artistas,
                                    @Param("excluir") Collection<Long> excluir, Pageable limite);

    /** Músicas que o usuário publicou, da mais recente para a mais antiga. */
    @Query("select m from Musica m where m.publicador.id = :u order by m.criadoEm desc, m.id desc")
    List<Musica> publicadasPor(@Param("u") Long usuarioId);

    Optional<Musica> findByIdAndPublicadorId(Long id, Long publicadorId);

    /** Ids das músicas que o usuário publicou (a recomendação não oferece a própria música). */
    @Query("select m.id from Musica m where m.publicador.id = :u")
    List<Long> idsPublicadasPor(@Param("u") Long usuarioId);

    /**
     * Grava o resultado da busca automática de letra só se a música continua sem letra e sem busca: uma letra
     * que quem publicou acabou de salvar, ou outra busca que terminou antes, nunca é sobrescrita.
     * Devolve 1 quando gravou.
     */
    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("""
            update Musica m
               set m.letra = :letra, m.letraOrigem = :origem, m.letraSincronizada = :sincronizada,
                   m.letraBuscada = true
             where m.id = :id and m.letra is null and m.letraBuscada = false
            """)
    int gravarLetraBuscada(@Param("id") Long id, @Param("letra") String letra, @Param("origem") LetraOrigem origem,
                           @Param("sincronizada") String sincronizada);
}
