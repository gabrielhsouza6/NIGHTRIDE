# Fluxo: playlists

**Ciclo 1.** Criar, editar, ordenar, tornar pública ou privada e apagar playlists.

```mermaid
sequenceDiagram
    actor U as Dono
    participant FE as Frontend
    participant API as PlaylistController
    participant S as PlaylistService
    participant DB as PostgreSQL
    U->>FE: "Adicionar à playlist" numa música
    FE->>API: GET /api/playlists/minhas
    U->>FE: escolhe playlist (ou "Nova playlist")
    FE->>API: POST /api/playlists/{id}/musicas { musicaId }
    API->>S: adicionar(usuarioId, playlistId, musicaId)
    S->>S: é o dono? senão ProibidoException
    S->>DB: INSERT playlist_itens (posicao = última + 1)
    API-->>FE: 201 PlaylistItemResponse
```

## Regras

- Criar: `POST /api/playlists { nome, descricao?, publica? }`. Nova playlist nasce **privada** (`publica = false`).
- Ver: `GET /api/playlists/{id}` → dono vê sempre; outros só se `publica`. Privada de outra pessoa → 404.
- Editar nome, descrição e visibilidade: `PUT /api/playlists/{id}` (dono).
- Apagar: `DELETE /api/playlists/{id}` (dono) apaga os itens junto.
- Itens: a mesma música pode entrar mais de uma vez. Remover usa o `itemId`, não o `musicaId`.
- Reordenar: `PUT /api/playlists/{id}/ordem` com a lista completa de `itemId` na nova ordem; o service confere que são exatamente os itens da playlist e regrava `posicao` de 0 a n-1. Lista diferente → 400.
- Playlist pública aparece no perfil do dono e na busca de playlists.
- Limite: 500 itens por playlist (409 ao passar).

## Telas

- `/playlists`: minhas playlists, botão "Criar playlist".
- `/playlist/:id`: nome, dono, selo "Pública" ou "Privada", "Tocar" (a playlist vira a fila), músicas desenhadas como **linha e paradas** ([DESIGN.md](DESIGN.md#linha-e-paradas)). Dono pode renomear, trocar visibilidade, remover itens e reordenar (arrastar, ou botões "subir/descer" acessíveis por teclado).
- Vazia: "Playlist vazia. Use “Adicionar à playlist” em qualquer música."
- Diálogo "Adicionar à playlist": lista das minhas playlists + criar nova com nome, sem sair da tela.

## Testes mínimos

- Outro usuário não adiciona item em playlist alheia (403) nem vê privada (404).
- Reordenar com itens faltando → 400; com a lista certa → posições 0..n-1.
- Nova playlist é privada.
