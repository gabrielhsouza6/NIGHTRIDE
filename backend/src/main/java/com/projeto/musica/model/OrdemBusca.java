package com.projeto.musica.model;

/**
 * Ordem da lista única da busca (publicadas + Jamendo intercaladas).
 * {@code ordemJamendo} é o valor do parâmetro {@code order} da API do Jamendo; nulo usa a ordem padrão dela.
 */
public enum OrdemBusca {
    /** Reproduções nesta plataforma; no empate, publicada antes, e o Jamendo segue a popularidade dele. */
    MAIS_TOCADAS("popularity_total"),
    /** Título igual ao termo, depois começa com ele, depois contém, depois artista. */
    RELEVANCIA(null),
    /** Título em ordem alfabética. */
    NOME("name"),
    /** Data de publicação aqui ou de lançamento no Jamendo, da mais nova para a mais antiga. */
    RECENTES("releasedate_desc");

    private final String ordemJamendo;

    OrdemBusca(String ordemJamendo) {
        this.ordemJamendo = ordemJamendo;
    }

    public String getOrdemJamendo() {
        return ordemJamendo;
    }
}
