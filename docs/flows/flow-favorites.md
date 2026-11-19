# Fluxo: favoritas

**Ciclo 1.** Guardar músicas com um toque no coração.

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant API as FavoritoController
    participant S as FavoritoService
    participant DB as PostgreSQL
    U->>FE: toca no coração
    FE->>FE: atualiza o ícone na hora (otimista)
    FE->>API: PUT /api/favoritos/{musicaId}
    API->>S: favoritar(usuarioId, musicaId)
    S->>DB: adiciona em favoritos (se ainda não estiver)
    API-->>FE: 204
    alt erro
        FE->>FE: desfaz o ícone e mostra aviso
    end
```

## Regras

- `PUT /api/favoritos/{musicaId}` e `DELETE /api/favoritos/{musicaId}` são idempotentes: favoritar duas vezes não dá erro, desfavoritar o que não é favorito também não.
- Música inexistente → 404.
- `GET /api/favoritos?page=` → `MusicaResumo` das favoritas, da mais recente para a mais antiga (ordem de inserção).
- O campo `favorita` vem preenchido em toda lista e detalhe de música quando há token.

## Tela `/favoritos`

- Lista de músicas com tocar tudo (a lista vira a fila).
- Vazio: "Nenhuma favorita ainda. Toque no coração de uma música para guardá-la aqui."
- O coração existe também na página da música, nos cartões e na barra do player. O ícone muda de contorno para preenchido; o `aria-pressed` acompanha.

## Testes mínimos

- Favoritar duas vezes mantém uma entrada; desfavoritar remove.
- Lista de favoritas só traz as do usuário logado.
