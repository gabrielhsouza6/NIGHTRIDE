# Fluxo: recomendações

Duas formas, com o mesmo cálculo (`service/Recomendador`):

- **Continuação da fila (implementada no ciclo 2):** quando a fila chega à última música, o player pede sugestões pelo que acabou de tocar e as põe no fim. A música não para.
- **"Para você" no início (planejada):** a seção de recomendações da tela inicial, a partir do histórico.

## Continuação da fila

```mermaid
sequenceDiagram
    participant P as PlayerContext
    participant API as RecomendacaoController
    participant S as RecomendacaoService
    participant R as Repositories
    participant J as JamendoClient
    P->>P: a última música da fila começou a tocar (com sessão)
    P->>API: GET /api/recomendacoes/continuacao?sementes=ids tocados&excluir=ids da fila&quantidade=5
    API->>S: continuar(usuario, sementes, excluir, 5)
    S->>R: sementes, últimas 50 do histórico, tocadas nos últimos 2 dias, publicadas pelo usuário
    S->>S: perfil (gêneros, artistas, etiquetas, andamento, voz)
    S->>R: candidatas: mesmos gêneros/artistas, coescuta ("quem ouviu também ouviu")
    opt menos de 2 candidatas por vaga
        S->>R: mais tocadas da plataforma
        S->>J: faixas populares com as etiquetas do perfil (importadas no acervo)
    end
    S->>S: nota de cada candidata e escolha com variedade
    S-->>API: { musicas, externoIndisponivel }
    API-->>P: 200
    P->>P: fila + sugestões (marca onde começam)
```

### O cálculo

1. **Perfil** do que tocou: as sementes (as últimas 10 da fila; cada uma mais antiga pesa 80% da seguinte) valem 75%, as últimas 50 músicas do histórico valem 25%. Sem fila tocada, só o histórico. O perfil soma gêneros, artistas, etiquetas do som (clima como "energetic", "calm"; instrumentos), andamento médio e voz (vocal/instrumental).
2. **Nota** de cada candidata (0 a 1): gênero 0,26 + etiquetas 0,22 (cosseno) + artista 0,10 + andamento 0,07 + voz 0,05 + **coescuta 0,25** (outros ouvintes que tocaram as sementes tocaram esta) + popularidade 0,05 (logarítmica). A coescuta pesa quase como o gênero: é o que traz uma música de outro gênero que combina.
3. **Escolha com variedade** (relevância marginal máxima): cada nova escolhida perde até 0,35 por se parecer com as já escolhidas (mesmo artista pesa mais), e o mesmo artista da última tocada perde 0,1. A fila não vira cinco músicas do mesmo artista.

### Regras

- Fora: o que já está na fila, o que o ouvinte tocou nos últimos 2 dias, as músicas que ele publicou.
- Acervo com pouca coisa parecida: completa com as mais tocadas da plataforma e, depois, com faixas populares do Jamendo com as etiquetas (ou o gênero) do perfil; essas faixas entram no acervo com etiquetas, andamento e voz. Jamendo fora do ar: só o acervo, `externoIndisponivel: true`.
- Etiquetas, andamento e voz vêm do `musicinfo` do Jamendo e são gravados a cada importação (busca ou recomendação). Músicas publicadas e faixas importadas antes disso não os têm: contam gênero, artista, coescuta e popularidade.
- Uma vez por fila (a chave é a lista de ids); sem sessão não pede; falha só deixa a fila acabar. Se a fila mudar enquanto a resposta não chega, a resposta é descartada.
- Ao chegar à última das sugestões, a continuação se repete com elas como sementes.

### Tela

"Próximas paradas" no tocando agora diz de onde vem a fila: "Procurando músicas parecidas com o que você ouviu para continuar." enquanto espera; "Depois de “{título}”, a fila segue com sugestões pelo que você ouviu."; "Tocando sugestões escolhidas pelo que você ouviu."; e "Fim da linha: esta é a última música da fila." quando não há o que sugerir.

### Testes

- `RecomendadorTest`: sementes recentes pesam mais; prefere o que se parece com o que tocou; etiquetas, andamento e voz diferenciam músicas do mesmo gênero; variedade de artistas; coescuta conta; sem perfil vale a popularidade.
- `RecomendacaoServiceIT`: continua no gênero sem repetir a fila; não repete o tocado nos últimos dias nem a própria música; coescuta influencia; acervo pequeno busca no Jamendo e guarda o som; Jamendo fora do ar usa o acervo; rota exige login.
- `PlayerContext.test`, `fila.test`: pede na última música, põe no fim e segue tocando; não pede antes da última nem sem sessão; falha mantém a fila e não repete o pedido.

## "Para você" no início (planejada)

Seção "Para você" no início, com a frase "Porque você ouve rock e jazz" (ou "Para começar" sem histórico): o mesmo `Recomendador`, com o histórico como perfil e sem sementes; exclui músicas ouvidas nos últimos 30 dias e as do próprio usuário. `GET /api/recomendacoes` → `{ generos, musicas (até 20), externoIndisponivel }`.
