package com.projeto.musica.repository;

import com.projeto.musica.model.Genero;
import com.projeto.musica.model.Musica;
import com.projeto.musica.model.OrdemBusca;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.TypedQuery;
import java.util.List;

/**
 * Consulta montada em código porque a ordem varia. Só trechos fixos entram no texto;
 * termo e gênero vão sempre como parâmetro; o termo dentro de LIKE é escapado (Like) e o igual usa o
 * termo cru. O filtro de gênero só entra quando há gênero, para o PostgreSQL nunca receber um
 * parâmetro nulo sem tipo.
 */
class MusicaRepositoryCustomImpl implements MusicaRepositoryCustom {

    @PersistenceContext
    private EntityManager em;

    @Override
    public List<Musica> buscarPublicadas(String termo, Genero genero, OrdemBusca ordem, int deslocamento,
            int limite) {
        String t = termo == null ? "" : termo;
        StringBuilder jpql = new StringBuilder("""
                select m from Musica m
                where m.origem = com.projeto.musica.model.Origem.PUBLICADA
                  and (lower(m.titulo) like :padrao escape '\\'
                       or lower(m.artista) like :padrao escape '\\')
                """);
        if (genero != null) {
            jpql.append(" and m.genero = :genero");
        }
        jpql.append(" order by ").append(ordenacao(ordem));
        TypedQuery<Musica> q = em.createQuery(jpql.toString(), Musica.class)
                .setParameter("padrao", "%" + Like.escapar(t) + "%")
                .setFirstResult(Math.max(deslocamento, 0))
                .setMaxResults(limite);
        if (ordem == OrdemBusca.RELEVANCIA) {
            q.setParameter("termo", t).setParameter("comeco", Like.escapar(t) + "%");
        }
        if (genero != null) {
            q.setParameter("genero", genero);
        }
        return q.getResultList();
    }

    /** Mesmo critério que o BuscaService usa para comparar com o Jamendo; m.id desempata. */
    private static String ordenacao(OrdemBusca ordem) {
        return switch (ordem) {
            case MAIS_TOCADAS -> "(select count(r) from Reproducao r where r.musica = m) desc, lower(m.titulo), m.id";
            case RELEVANCIA -> """
                    case when lower(m.titulo) = :termo then 0
                         when lower(m.titulo) like :comeco escape '\\' then 1
                         when lower(m.titulo) like :padrao escape '\\' then 2
                         when lower(m.artista) = :termo then 3
                         else 4 end, lower(m.titulo), m.id""";
            case NOME -> "lower(m.titulo), m.id";
            case RECENTES -> "m.criadoEm desc, m.id desc";
        };
    }
}
