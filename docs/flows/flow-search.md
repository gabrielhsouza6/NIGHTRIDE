# Fluxo: busca

**Ciclo 1.** Busca de músicas no acervo local e no Jamendo, e busca de playlists públicas.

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
    FE->>API: GET /api/musicas/busca?q=mar&genero=POP&page=0
    API->>S: buscar(q, genero, page)
    S->>J: tracks?search=mar&tags=pop&include=musicinfo
    alt Jamendo respondeu
        J-->>S: faixas
        S->>R: upsert por (JAMENDO, idExterno)
    else falhou ou passou de 5 s
        S->>S: externoIndisponivel = true
    end
    S->>R: músicas PUBLICADAS que batem (título ou artista contém q, gênero)
    S-->>API: BuscaResponse (duas seções)
    API-->>FE: 200
```

**Resposta** `BuscaResponse`, em duas seções independentes:

```json
{
  "publicadas": { "conteudo": [MusicaResumo], "pagina": 0, "totalPaginas": 3, "totalItens": 47 },
  "jamendo":    { "itens": [MusicaResumo], "pagina": 0, "temMais": true },
  "externoIndisponivel": false
}
```

`MusicaResumo`: `id`, `titulo`, `artista`, `genero`, `duracaoSegundos`, `capaUrl` (sempre a nossa rota `/api/musicas/{id}/capa`), `origem`, `favorita`.

## Regras

- Termo vazio e sem gênero: devolve em `publicadas` as músicas mais tocadas da plataforma (qualquer origem, ordem por número de reproduções) e `jamendo` vazio, sem chamar o Jamendo.
- Termo com menos de 2 caracteres: 400 com mensagem "Digite pelo menos 2 letras."
- **`publicadas`**: só `origem = PUBLICADA`, `LOWER(titulo) LIKE` ou `LOWER(artista) LIKE`, filtrando por gênero; paginada pelo banco (`?page=`, 20 por página), ordem por título. Busca fonética e sem acento não são objetivo.
- **`jamendo`**: a página do Jamendo correspondente (`?paginaJamendo=`, `limit=20`, `offset = paginaJamendo × 20`, `fullcount=true`). Cada faixa é gravada ou atualizada no banco (upsert por `idExterno`) antes de responder, para ganhar `id` local. `temMais` vem da contagem total do Jamendo.
- As duas seções paginam separadamente, cada uma com seu "Mostrar mais". A primeira chamada traz a página 0 das duas.
- Uma música importada antes aparece só na seção `jamendo` (nunca nas duas).
- Upsert do Jamendo atualiza título, artista, duração, URLs, licença e permissão de download; nunca apaga.
- Gênero do Jamendo: primeira tag reconhecida em `Genero`, senão `OUTRO`.
- Esta divisão em duas seções é a solução atual e pode ser revista num ciclo futuro.

## Busca de playlists públicas

`GET /api/playlists/busca?q=` → playlists com `publica = true` cujo nome contém o termo, com dono e número de músicas. Só local.

## Tela `/buscar`

- Campo grande com o foco ao abrir a tela; chips de gênero; abas Músicas / Playlists.
- Duas seções na aba Músicas: **"Publicadas Aqui"** (`publicadas`) e **"Músicas Populares"** (`jamendo`), cada uma com seu "Mostrar mais".
- `externoIndisponivel`: no lugar da seção "Músicas Populares", "O Jamendo não respondeu. Mostrando só as músicas publicadas aqui."
- Vazio: "Nada encontrado para “{termo}”. Tente outro nome ou outro gênero."
- Clicar no cartão abre `/musica/:id`; o botão de tocar toca na hora, com a lista de resultados como fila.

## Testes mínimos

- Busca com Jamendo simulado devolve faixas importadas com `id` local na seção `jamendo` e não duplica numa segunda busca; `publicadas` não traz músicas do Jamendo.
- Jamendo lançando exceção → resposta 200 com `externoIndisponivel: true` e só resultados locais.
- Termo de 1 letra → 400.
