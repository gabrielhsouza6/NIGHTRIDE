# Fluxo: painel

**Ciclo 3.** Números das músicas publicadas pelo usuário.

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as PainelController
    participant S as PainelService
    participant R as Repositories
    FE->>API: GET /api/painel
    API->>S: painel(usuarioId)
    S->>R: contagens agregadas (uma consulta por métrica, GROUP BY)
    S-->>API: PainelResponse
    API-->>FE: 200
```

## Dados

`PainelResponse`:

| Campo | Conteúdo |
|---|---|
| `totalReproducoes` | soma das reproduções de todas as minhas músicas |
| `totalFavoritos` | quantas vezes minhas músicas foram favoritadas |
| `seguidores` | meus seguidores |
| `reproducoesPorDia` | últimos 30 dias, `[{ data, total }]`, dias sem reprodução com 0 |
| `musicas` | por música: `id`, `titulo`, `reproducoes`, `reproducoes30d`, `favoritos`, `emPlaylists`, `publicadaEm` |

- Conta reproduções de qualquer usuário, inclusive do próprio publicador.
- Consultas agregadas no repository (`@Query` com `COUNT` e `GROUP BY`), sem carregar reproduções em memória.
- Sem músicas publicadas: tudo zero e a lista vazia.

## Tela `/painel`

- Três números no topo (reproduções, favoritos, seguidores) com rótulo ao lado, sem enfeite.
- Gráfico de linhas das reproduções dos últimos 30 dias.
- Tabela das músicas, ordenável por coluna, números tabulares.
- Vazio: "Você ainda não publicou músicas." + botão "Publicar música".

## Testes mínimos

- Painel soma só reproduções das minhas músicas.
- `reproducoesPorDia` tem 30 entradas, com zeros nos dias vazios.
