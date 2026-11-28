# Fluxo: publicar música

**Ciclo 1** (áudio, capa, dados, letra, permitir download). **Ciclo 2** acrescenta cifras e partituras ([flow-lyrics-sheets.md](flow-lyrics-sheets.md)). **Ciclo 3** acrescenta o clipe de vídeo.

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant API as MusicaController
    participant S as PublicacaoService
    participant AS as ArmazenamentoService
    participant DB as PostgreSQL
    U->>FE: preenche formulário e escolhe arquivos
    FE->>API: POST /api/musicas (multipart)
    API->>S: publicar(usuarioId, dados, audio, capa?, video?)
    S->>AS: validar e gravar áudio (obrigatório)
    S->>AS: validar e gravar capa / vídeo (se enviados)
    alt arquivo inválido
        AS-->>API: ArquivoInvalidoException
        API-->>FE: 400 { campos: { audio: "Envie um arquivo MP3, OGG, WAV ou M4A de até 20 MB." } }
    else ok
        S->>DB: INSERT musicas (origem = PUBLICADA)
        API-->>FE: 201 MusicaDetalhe
        FE->>FE: vai para /musica/{id}
    end
```

## Entrada (multipart)

| Parte | Obrigatório | Regras |
|---|---|---|
| `dados` (JSON) | sim | `titulo` 1–120, `artista` 1–120 (padrão: nome de exibição), `genero` (enum), `letra` até 20.000, `permiteDownload` (padrão true) |
| `audio` | sim | MP3, OGG, WAV, M4A; até 20 MB |
| `capa` | não | JPEG, PNG, WebP; até 5 MB |
| `video` | não (ciclo 3) | MP4, WebM; até 100 MB |

- `duracaoSegundos` vem do frontend, lido do arquivo com um `<audio>` antes de enviar (o backend não decodifica áudio). Aceito entre 1 s e 30 min.
- Se o service falhar depois de gravar arquivos, apaga os arquivos já gravados (nada órfão no disco).
- Letra digitada grava `letraOrigem = PUBLICADOR`, `letraBuscada = true` (não consulta o LRCLIB).
- Tempo por palavra: ao escolher o áudio, o formulário pode pedir uma análise (`POST /api/analises`, ver ARCHITECTURE 3.6) e alinha a letra digitada às palavras que o modelo ouviu; a pessoa também pode marcar à mão. Antes de enviar, o frontend confere os tempos contra a duração (estimados do modelo são limitados a [0, duração] e nunca decrescem; marca à mão fora de ordem ou além do fim vira erro no campo Letra) e manda `letraSincronizada` em `dados` (LRC estendido, `[mm:ss.xx] <mm:ss.xx>palavra ...`). O servidor confere palavra a palavra contra `letra`: texto diferente responde "Os tempos da letra não conferem com o texto."; tempos fora de ordem ou além da duração (+ 1 s), "Os tempos da letra estão fora de ordem ou passam do fim da música." (400 no campo `letra`). Na edição, sem `letraSincronizada` e com o texto igual, os tempos guardados são mantidos.

## Editar e apagar

- `PUT /api/musicas/{id}` (dono, multipart, mesmas partes, todas opcionais): troca dados e substitui arquivos enviados, apagando os antigos. Músicas do Jamendo não podem ser editadas (403).
- `dados` na edição traz todos os campos de texto (o frontend envia o estado completo do formulário), mais `removerCapa` e `removerVideo` (boolean, padrão false) para tirar a capa ou o clipe sem enviar outro. O áudio não pode ser removido, só substituído.
- Letra apagada (vazia) na edição: `letra = null`, `letraOrigem = null`, `letraBuscada = false`, para o LRCLIB ser consultado na próxima vez. Letra alterada: `letraOrigem = PUBLICADOR`, `letraBuscada = true`.
- `DELETE /api/musicas/{id}` (dono): apaga arquivos, materiais, itens de playlist, reproduções e favoritos, numa transação. O frontend pede confirmação ("Apagar “{título}”? Isso tira a música de todas as playlists."). Depois de apagar, a tela vai para o Painel (`/painel`).

## Tela `/publicar` (e `/musica/:id/editar`)

Uma página com seções na ordem: Áudio → Dados (título, artista, gênero) → Letra → Capa e clipe → Cifras e partituras (ciclo 2) → Download. Botão final "Publicar música" (na edição: "Salvar alterações"). Mostra o progresso do envio; desabilita o botão durante o envio; erros por campo.

## Testes mínimos

- Publicar sem áudio → 400; com áudio de tipo errado → 400.
- Publicação grava `origem = PUBLICADA`, `publicador` = usuário logado.
- Outro usuário editando → 403. Apagar remove a música das playlists.
