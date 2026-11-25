# Fluxo: busca

**Ciclo 1, revisto depois.** Busca de músicas numa lista única (acervo local e Jamendo intercalados) e busca de playlists públicas.

## Busca de músicas

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant API as MusicaController
    participant S as BuscaService
    participant R as MusicaRepository
    participant J as JamendoClient
    U->>FE: digita termo (espera 300 ms sem digitar)
    FE->>API: GET /api/musicas/busca?q=mar&genero=POP&ordem=NOME&local=0&jamendo=0
    API->>S: buscar(q, genero, ordem, local, jamendo)
    S->>R: até 21 PUBLICADAS que batem, na ordem pedida, a partir de "local"
    S->>J: tracks?search=mar&tags=pop&order=name&offset=0
    alt Jamendo respondeu
        J-->>S: até 20 faixas
        S->>R: upsert por (JAMENDO, idExterno)
    else falhou ou passou de 5 s
        S->>S: externoIndisponivel = true
    end
    S->>S: intercala as duas fatias, fica com 20
    S-->>API: BuscaResponse (lista única + de onde cada fonte continua)
    API-->>FE: 200
```

**Resposta** `BuscaResponse`:

```json
{
  "itens": [MusicaResumo],
  "proximoLocal": 7,
  "proximoJamendo": 13,
  "temMais": true,
  "externoIndisponivel": false
}
```

`MusicaResumo`: `id`, `titulo`, `artista`, `genero`, `duracaoSegundos`, `capaUrl` (sempre a nossa rota `/api/musicas/{id}/capa`), `origem`, `favorita`.

## Ordens (`?ordem=`)

| Valor | Publicadas (banco) | Jamendo (`order=`) | Entre as duas |
|---|---|---|---|
| `MAIS_TOCADAS` (padrão) | reproduções aqui, depois título | `popularity_total` | mais reproduções aqui primeiro; empate: a publicada vem antes |
| `RELEVANCIA` | título igual ao termo, começa com, contém, artista igual, resto | sem `order` (padrão do Jamendo; `order=relevance` volta vazio) | a mesma pontuação, calculada no `BuscaService` |
| `NOME` | título | `name` | título, comparado com `Collator` pt-BR |
| `RECENTES` | `criadoEm` (publicação) | `releasedate_desc` | data de publicação aqui contra data de lançamento no Jamendo (`lancadaEm`); sem data fica por último |

## Regras

- Termo vazio e sem gênero: as mais tocadas da plataforma (qualquer origem, por número de reproduções), sem chamar o Jamendo; `ordem` é ignorada.
- Termo com menos de 2 caracteres: 400 com mensagem "Digite pelo menos 2 letras."
- **Intercalação:** cada fonte já vem ordenada. O serviço pega a próxima fatia de cada uma (21 publicadas, 20 do Jamendo) e junta como dois montes ordenados, comparando só a cabeça de cada monte, até ter 20. Se a fatia do Jamendo acabar e ele tiver mais, para antes, para nenhuma publicada passar na frente de faixas que ainda nem vieram.
- **"Mostrar mais":** a resposta diz quanto foi usado de cada fonte (`proximoLocal`, `proximoJamendo`) e o frontend devolve esses números em `?local=&jamendo=`. Nada se repete nem é pulado. O offset do Jamendo conta faixas cruas, inclusive as descartadas na importação.
- **Exatidão:** em `NOME` e `RECENTES` as duas fontes ordenam pelo mesmo critério e a ordem é exata entre páginas. Em `MAIS_TOCADAS` e `RELEVANCIA` o Jamendo ordena pelo critério dele (popularidade, relevância própria), então a intercalação é aproximada.
- Cada faixa do Jamendo é gravada ou atualizada no banco (upsert por `idExterno`) antes de responder, para ganhar `id` local; o upsert também grava `lancadaEm`. A consulta das publicadas só traz `origem = PUBLICADA`, então nada aparece duas vezes.
- Jamendo fora do ar: a lista vem só com publicadas, `externoIndisponivel: true` e `proximoJamendo` igual ao pedido.
- Gênero do Jamendo: primeira tag reconhecida em `Genero`, senão `OUTRO`.

## Busca de playlists públicas

`GET /api/playlists/busca?q=` → playlists com `publica = true` cujo nome contém o termo, com dono e número de músicas. Só local.

## Tela `/buscar`

- Campo grande com o foco ao abrir a tela, sem rótulo visível (o título "Buscar músicas" já diz o que é; o nome acessível continua "Buscar músicas"); chips de gênero; abas Músicas / Playlists.
- Aba Músicas: uma grade só, sem títulos de seção e sem marcar a origem no cartão (as duas origens se comportam igual para quem ouve). A página da música continua com o crédito do Jamendo.
- "Ordenar por" (seletor nativo, à direita dos chips; no celular, embaixo): Mais tocadas, Relevância, Nome, Mais recentes. Só aparece quando há termo ou gênero. Trocar a ordem refaz a busca do começo.
- Carregando: cartões-esqueleto. `externoIndisponivel`: aviso "O Jamendo não respondeu. Mostrando só as músicas publicadas aqui." acima da lista.
- Vazio: "Nada encontrado para “{termo}”" com "Limpar busca" e, se houver gênero, "Tirar filtro de {gênero}".
- Clicar no cartão abre `/musica/:id`; o botão de tocar toca na hora, com a lista de resultados como fila.

## Estado no endereço (ciclo 3)

A URL é a fonte única do estado da busca: `/buscar?q=rock&aba=playlists&genero=ROCK&ordem=NOME`.

| Parâmetro | Valores | Padrão (sai do endereço) |
|---|---|---|
| `q` | termo digitado | vazio |
| `aba` | `musicas`, `playlists` | `musicas` |
| `genero` | valor de `Genero` (ex.: `ROCK`) | sem gênero |
| `ordem` | `MAIS_TOCADAS`, `RELEVANCIA`, `NOME`, `RECENTES` | `MAIS_TOCADAS` |

- Digitar atualiza `q` depois de 300 ms sem digitar, com `replace`: a busca não empilha uma entrada no histórico a cada letra.
- Trocar aba, gênero ou ordem empilha uma entrada nova no histórico.
- Abrir `/buscar?q=rock` já mostra os resultados de "rock", e voltar à busca pelo histórico restaura a mesma tela.
- Valor inválido no endereço é ignorado e volta ao padrão: `aba` desconhecida vira Músicas, `ordem` desconhecida vira Mais tocadas, `genero` fora da lista não filtra.
- Playlist aberta pela aba Playlists leva a `/buscar/playlist/:id` e volta para a busca com o mesmo endereço ([flow-playlists.md](flow-playlists.md)).

## Testes mínimos

- Intercala publicadas e Jamendo por nome numa lista só, com os cursores certos.
- "Mostrar mais" continua de onde cada fonte parou, sem repetir nem pular.
- Não põe publicada na frente de faixa do Jamendo que ainda não veio.
- Cada ordem compara as duas origens como na tabela acima.
- Jamendo lançando exceção → resposta 200 com `externoIndisponivel: true`, só publicadas e `proximoJamendo` inalterado.
- Termo de 1 letra → 400; `ordem` inválida → 400.
