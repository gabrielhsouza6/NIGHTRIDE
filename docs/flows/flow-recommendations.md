# Fluxo: recomendações

**Ciclo 2.** Recomendação simples: músicas dos gêneros que o usuário mais escuta.

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as RecomendacaoController
    participant S as RecomendacaoService
    participant R as Repositories
    participant J as JamendoClient
    FE->>API: GET /api/recomendacoes
    API->>S: recomendar(usuarioId)
    S->>R: gêneros das últimas 100 reproduções, contados
    alt tem histórico
        S->>S: top 3 gêneros (ignora OUTRO)
        S->>R: músicas locais desses gêneros que o usuário não ouviu nos últimos 30 dias
        opt menos de 20 músicas
            S->>J: tracks?tags=<tag>&order=popularity_week (por gênero)
            S->>R: upsert das faixas do Jamendo
        end
    else sem histórico
        S->>R: mais tocadas da plataforma
        opt menos de 20
            S->>J: tracks?order=popularity_week
        end
    end
    S-->>API: RecomendacaoResponse
    API-->>FE: 200
```

## Regras

- Resposta: `{ generos: ["Rock", "Jazz"], musicas: [MusicaResumo] (até 20), externoIndisponivel }`. `generos` vazio quando é recomendação "para começar".
- Distribuição: as 20 vagas divididas pelos gêneros em proporção às reproduções (ex.: 60% rock, 40% jazz), arredondando.
- Exclui músicas ouvidas nos últimos 30 dias e as do próprio usuário.
- Sem cache: calcula a cada chamada (volume pequeno). O frontend chama ao abrir o início.
- Jamendo fora do ar: usa só o acervo local e marca `externoIndisponivel`.

## Tela

Início, seção "Para você" com a frase "Porque você ouve rock e jazz" (ou "Para começar" sem histórico). Cartões de música; tocar usa a seção como fila.

## Testes mínimos

- Histórico simulado com 6 rock e 4 jazz → gêneros `[ROCK, JAZZ]` nessa ordem, sem músicas ouvidas nos últimos 30 dias.
- Sem histórico → mais tocadas.
- Jamendo lançando exceção → resposta 200 com `externoIndisponivel: true`.
