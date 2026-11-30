# Fluxo: painel

**Ciclo 3.** Números das músicas publicadas pelo usuário: reproduções, minutos ouvidos, favoritos e playlists. A escuta completa que alimenta os minutos está em [flow-player.md](flow-player.md).

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as PainelController
    participant S as PainelService
    participant R as Repositories
    FE->>API: GET /api/painel
    API->>S: painel(usuarioId)
    S->>R: contagens agregadas (COUNT e SUM com GROUP BY, uma consulta por métrica)
    S->>R: instantes das reproduções dos últimos 30 dias (agrupados por dia no service)
    S-->>API: PainelResponse
    API-->>FE: 200
    FE->>API: PUT /api/painel/musicas/{id} { noPainel }
    API->>S: definirNoPainel(usuarioId, id, noPainel)
    API-->>FE: 204
    FE->>API: GET /api/painel (recarrega os totais e o gráfico)
```

## Dados

`PainelResponse`. Os totais e o gráfico só contam as minhas músicas publicadas com `noPainel = true`.

| Campo | Conteúdo |
|---|---|
| `totalReproducoes` | reproduções dessas músicas, de outros usuários, sem as do próprio publicador |
| `minutosOuvidos` | soma de (escutas completas × duração) / 60, arredondado para baixo |
| `totalFavoritos` | quantas vezes essas músicas foram favoritadas |
| `totalEmPlaylists` | em quantas playlists distintas essas músicas aparecem (públicas ou privadas; é só um número) |
| `reproducoesPorDia` | últimos 30 dias (fuso `America/Sao_Paulo`), `[{ data, total }]`, dias sem reprodução com 0 |
| `musicas` | **todas** as minhas músicas publicadas, inclusive as fora do painel |

`PainelMusica` (cada item de `musicas`): `id`, `titulo`, `noPainel`, `reproducoes`, `minutosOuvidos`, `favoritos`, `emPlaylists`, `publicadaEm`.

## Regras

- **Reproduções** são os registros de 30 s (ou do fim, se a música for mais curta), como no histórico. Os **minutos** usam só as escutas completas (90% ouvidos).
- Não conta as reproduções feitas pelo próprio publicador: elas saem das reproduções (total e por música), dos minutos ouvidos e do gráfico dos 30 dias. Favoritos e playlists não mudam. Nada é apagado: as reproduções do autor continuam gravadas (histórico, recomendação e músicas mais tocadas as usam) e o Painel só deixa de lê-las.
- Música fora do painel (`noPainel = false`) sai dos totais e do gráfico, mas continua na lista `musicas`, com o interruptor desligado. Assim dá para voltar atrás.
- Música sem duração conta 0 minutos.
- Seguidores não entram no painel neste ciclo. Ficam para o fluxo de seguir.
- Reproduções anteriores ao ciclo 3 não têm a marca de escuta completa. Por isso a tela mostra "Minutos contados desde 25/11/2026" (constante `INICIO_MINUTOS` em `api/painel.ts`).
- Consultas: totais e contagens por música são `COUNT` e `SUM` com `GROUP BY` no repository. A série dos 30 dias lê só os instantes desde o início da janela e agrupa por dia no service (`ReproducaoRepository.instantesDesde`).
- Sem músicas publicadas: tudo zero e a lista vazia.

## Endpoints

- `GET /api/painel` (JWT): `PainelResponse`.
- `PUT /api/painel/musicas/{id}` (JWT) com `{ "noPainel": false }`: 204. Música que não é minha: 404 "Música não encontrada.".

## Tela `/painel`

- Lugar: fundão ("Última fila" no corredor), ao lado de Publicar.
- Topo: o título "Painel" e, quando há músicas, o botão "Publicar música" (vai para `/publicar`). Se não couber, o botão desce para baixo do título.
- Quatro números no topo, com rótulo ao lado (Reproduções, Minutos ouvidos, Favoritos, Em playlists), em números tabulares. A nota "Minutos contados desde 25/11/2026" fica embaixo deles. No celular, grade 2×2.
- Gráfico de linha das reproduções dos últimos 30 dias. A linha usa a cor de texto, sem âmbar. Um texto descreve o total e o pico para leitor de tela, e uma tabela oculta traz os valores.
- Tabela das músicas, ordenável pelos cabeçalhos (botões com `aria-sort`), em números tabulares. Cada linha tem o interruptor "Contar no painel" (checkbox). Ele é otimista e volta atrás em caso de erro. Ao mudar, a tela recarrega os totais e o gráfico. A última coluna ("Ações", cabeçalho só para leitor de tela) tem, por música, o link "Editar" (vai para `/musica/:id/editar`; nome acessível "Editar {título}") e o botão "Apagar" (nome acessível "Apagar {título}"). No celular, a tabela vira lista, uma música por bloco, e Editar e Apagar ficam juntos numa linha própria do bloco, à esquerda.
- Apagar: abre a janela "Apagar música" com "Apagar “{título}”? Isso tira a música de todas as playlists.", "Sim, apagar" e "Cancelar" (o foco começa em Cancelar). Cancelar, Escape ou clique no fundo fecham sem apagar e devolvem o foco ao botão. Confirmado (`DELETE /api/musicas/{id}`), a tela continua no Painel: a música sai da tabela, os totais e o gráfico recarregam, `role="status"` diz "“{título}” foi apagada." e o foco vai para "Suas músicas" (ou para "Painel", no estado vazio, se era a última). Erro ao apagar: a janela fica aberta com a mensagem e nada sai da tabela. Erro só na recarga: a música continua fora e aparece "A música foi apagada, mas não deu para recarregar os números. Recarregue a página.".
- Todas as músicas fora do painel: totais zerados e o aviso "Nenhuma música está contando no painel.".
- Vazio: "Você ainda não publicou músicas." com "Publicar música".

## Testes mínimos

- Painel soma só reproduções das minhas músicas (`painelSomaSoMinhasMusicas`).
- Música fora do painel sai dos totais e continua na lista (`musicaForaDoPainelSaiDosTotaisMasFicaNaLista`).
- Minutos usam só escutas completas (`minutosUsamSoEscutasCompletas`).
- Reproduções do próprio publicador não entram nas reproduções, nos minutos nem no gráfico (`reproducoesDoProprioPublicadorNaoContam`).
- `reproducoesPorDia` tem 30 entradas, com zeros nos dias vazios, e usa o fuso de São Paulo (`reproducoesPorDiaTem30EntradasComZeros`, `diaUsaOFusoDeSaoPauloENaoUtc`).
