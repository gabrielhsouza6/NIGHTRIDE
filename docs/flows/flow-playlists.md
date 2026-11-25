# Fluxo: playlists

**Ciclo 1.** Criar, editar, ordenar, tornar pública ou privada e apagar playlists. **Ciclo 3:** favoritar playlists públicas de outras pessoas.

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

## Favoritas (ciclo 3)

- Favoritar: `PUT /api/playlists/{id}/favorita` (JWT), 204, idempotente. Playlist inexistente ou privada de outra pessoa: 404 "Playlist não encontrada.". A própria: 400 "Você não pode favoritar a própria playlist.".
- Desfavoritar: `DELETE /api/playlists/{id}/favorita` (JWT), 204, idempotente. Id inexistente também responde 204.
- Lista: `GET /api/playlists/favoritas` (JWT) traz só as favoritas que **continuam públicas**, da favoritada mais recente para a mais antiga.
- Tornar a playlist privada não apaga a favoritação: ela só some da lista e volta se ficar pública de novo. Apagar a playlist apaga as favoritações dela na mesma transação.
- `GET /api/playlists/{id}` traz `favorita`: `null` para o dono e para visitante sem login; `true` ou `false` para outra pessoa logada.

## Telas

- `/playlists`: o título "Playlists" com o botão "Criar playlist" no canto; logo abaixo, as suas playlists (sem subtítulo) e depois a seção **"Favoritas"**. O botão abre a janela "Nova playlist" (diálogo nativo): campo "Nome da playlist" (máx. 80), "Criar" e "Cancelar". Esc, Cancelar ou clique no fundo fecham e devolvem o foco ao botão; nome vazio ou erro da API aparecem dentro da janela, que continua aberta; criar fecha e põe a nova no topo. `/playlists?nova=1` abre a janela já aberta e o `nova` sai do endereço ao fechar. "Favoritas" mostra as playlists favoritadas. Cada lista trata carregando, vazio e erro. Vazio das favoritas: "Você ainda não favoritou playlists." com o link "Buscar playlists" para `/buscar?aba=playlists`.
- `/playlist/:id`: nome, dono, selo "Pública" ou "Privada", "Tocar" (a playlist vira a fila), músicas desenhadas como **linha e paradas** ([DESIGN.md](DESIGN.md#linha-e-paradas)). Dono pode renomear, trocar visibilidade, remover itens e reordenar (arrastar, ou botões "subir/descer" acessíveis por teclado). Para outra pessoa, com playlist pública, há o botão de coração "Favoritar playlist" (`aria-pressed`). Ele é otimista: volta atrás e avisa em caso de erro.
- `/playlist/:id`: o topo mostra o botão de voltar, em todos os estados (carregando, ausente, erro e ok). Os links da aba Playlists (as suas e as favoritas) levam `state.de = 'playlists'` ("Voltar às playlists") e o link do Início leva `state.de = 'inicio'` ("Voltar ao início"); nos dois o botão volta uma entrada no histórico. Sem estado (link direto ou página recarregada), mostra "Voltar às playlists" e vai para `/playlists`.
- `/buscar/playlist/:id`: a mesma tela, aberta pela aba Playlists da busca. A navegação marca **Buscar**, e o topo mostra o botão "Voltar à busca". Com a marca de origem (o link leva `state.deBusca`), o botão volta uma entrada no histórico, com o mesmo endereço da busca. Sem a marca (link aberto direto ou página recarregada), vai para `/buscar`.
- Playlist que ficou privada ou foi apagada enquanto estava aberta: o estado "não encontrada".
- Vazia: "Playlist vazia. Use “Adicionar à playlist” em qualquer música."
- Diálogo "Adicionar à playlist": lista das minhas playlists + criar nova com nome, sem sair da tela.

## Testes mínimos

- Outro usuário não adiciona item em playlist alheia (403) nem vê privada (404).
- Reordenar com itens faltando → 400; com a lista certa → posições 0..n-1.
- Nova playlist é privada.
- Favoritar playlist pública de outra pessoa → 204 e aparece em favoritas; a própria → 400; privada de outra → 404 (`PlaylistFavoritaIT`).
- Favorita que fica privada some da lista e volta quando fica pública de novo (`favoritaQueFicouPrivadaSomeEVolta`).
