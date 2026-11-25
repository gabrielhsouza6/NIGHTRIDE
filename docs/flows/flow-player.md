# Fluxo: player

**Ciclo 1.** Tocar músicas, fila, barra do player, registro de reproduções e histórico. **Ciclo 3:** escuta completa, que alimenta o painel do artista. O modo em tela cheia está em [flow-now-playing.md](flow-now-playing.md).

## Tocar uma música

```mermaid
sequenceDiagram
    actor U as Usuário
    participant PC as PlayerContext
    participant A as <audio>
    participant API as MusicaController
    participant S as AudioService
    participant FS as Disco / Jamendo
    U->>PC: tocar(musica, fila)
    PC->>A: src = /api/musicas/{id}/audio
    A->>API: GET /audio (Range: bytes=0-)
    API->>S: abrirAudio(id, range)
    alt PUBLICADA
        S->>FS: lê storage/audio/<uuid>
    else JAMENDO
        S->>FS: GET audioUrl (repassa Range)
    end
    API-->>A: 206 Partial Content (audio/mpeg)
    A-->>PC: playing
    Note over PC: aos 30 s (ou no fim, se a música for mais curta)
    PC->>API: POST /api/musicas/{id}/reproducoes
    API-->>PC: 201 { id }
    Note over PC: ao ouvir 90% da música (tempo acumulado)
    PC->>API: PUT /api/reproducoes/{id}/completa
    API-->>PC: 204
```

## Regras

- **Endpoint de áudio** (`GET /api/musicas/{id}/audio`, público): suporta `Range` (o Spring MVC faz isso sozinho para `Resource` em disco; para o Jamendo o `Range` é repassado e a resposta copiada com `Content-Range`).
- Jamendo fora do ar ao tocar: 502; o player mostra "Não foi possível tocar esta música agora." e pula para a próxima depois de 3 s.
- **Reprodução**: registrada uma vez por vez que a música toca, aos 30 s ou no fim. Só com usuário logado (visitante na página pública ouve, mas não registra). A resposta é `201 { id }`, com o id da reprodução. A escuta completa não muda essa regra: histórico e "Mais tocadas" seguem iguais.
- **Escuta completa** (ciclo 3): a reprodução fica completa quando a pessoa ouviu 90% da duração. "Ouviu" é o tempo tocado acumulado: soma os avanços de `currentTime` de até 2 s entre duas atualizações. Salto (arrasto) e pausa não contam, e pular para o fim não conta. Cada carga da música (inclusive repetir) começa uma contagem nova.
- **Marcar completa**: `PUT /api/reproducoes/{id}/completa` (JWT), 204, idempotente. Reprodução de outro usuário ou inexistente: 404 "Reprodução não encontrada.". Se a música é curta e os 90% chegam antes dos 30 s, o frontend registra primeiro e marca em seguida, com o id devolvido. Falhas são silenciosas: não interrompem a música.
- **Fila**: tocar a partir de uma lista (busca, playlist, favoritas, perfil) usa aquela lista como fila, começando na música escolhida. Tocar de uma página de música isolada cria uma fila de um item.
- Fim da fila: com sessão, quando a última música começa, a fila ganha sugestões pelo que foi ouvido e segue tocando ([flow-recommendations.md](flow-recommendations.md)). Sem sessão, ou sem nada a sugerir, para. Sem repetição nem aleatório neste projeto.
- "Anterior" volta ao início da música se ela passou de 3 s; senão vai para a anterior.
- Trocar de tela não interrompe a música (o `<audio>` vive fora das rotas).
- Sair da conta para o player e limpa a fila.

## Página da música (`GET /api/musicas/{id}`, pública)

`MusicaDetalhe`: dados do resumo + `publicador` (username, nome) ou crédito do Jamendo (`licencaUrl`, `licencaNome`), `podeBaixar`, `temCapa`, `temVideo`, `temLetra` (null = ainda não buscada), e, quando há token, `favorita` e `materialPreferido`.

- `licencaNome` é derivado de `licencaUrl` por uma função do backend (ex.: `.../licenses/by-nc-sa/3.0/` → "CC BY-NC-SA 3.0"); não é gravado.
- Sem capa: `GET /capa` responde 404 e o frontend mostra um quadro `superficie` com as iniciais da música. Vídeo usa `Range` como o áudio. A tela `/musica/:id` mostra capa, título, artista, ações e as abas de letra/cifra/partitura ([flow-lyrics-sheets.md](flow-lyrics-sheets.md)).

## Histórico

`GET /api/historico?page=` → últimas músicas tocadas pelo usuário, uma entrada por música (a reprodução mais recente), em ordem da mais nova. Aparece no início como "Ouvidas recentemente".

## Barra do player

Ver [DESIGN.md](DESIGN.md#barra-do-player). Estados: sem música (barra escondida), carregando (play vira indicador de carregamento), tocando, pausado, erro.

## Testes mínimos

- `GET /audio` de música publicada com `Range` → 206 e `Content-Range` certo.
- `POST /reproducoes` sem token → 401; com token → grava `Reproducao` e devolve `{id}`, começando incompleta (`ReproducaoServiceIT`).
- `PUT /reproducoes/{id}/completa` de outro usuário → 404; com token → 204 e marca (`ReproducaoServiceIT`).
- Lógica da fila (frontend): próxima/anterior, regra dos 3 s, registro aos 30 s uma única vez.
- Escuta (frontend): avanço de até 2 s soma, salto não soma, 90% marca completa (`escuta.test.ts`).
