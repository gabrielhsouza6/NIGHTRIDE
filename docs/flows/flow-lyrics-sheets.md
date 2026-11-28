# Fluxo: letra, cifra e partitura

**Letra: implementada no ciclo 2. Cifras e partituras: ciclo 3.** Ler a letra (de quem publicou, do LRCLIB, a que o artista enviou ao Jamendo ou a reconhecida automaticamente do áudio, `TRANSCRICAO`, gravada por um fluxo offline), ver cifras e partituras e escolher automaticamente as do instrumento principal do usuário.

## Letra

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as MusicaController
    participant S as LetraService
    participant L as LrclibClient
    participant J as JamendoClient
    participant DB as PostgreSQL
    FE->>API: GET /api/musicas/{id}/letra
    API->>S: letra(id)
    alt tem letra ou letraBuscada = true
        S-->>API: o que está no banco
    else ainda não buscada
        S->>L: buscar(titulo, artista, duracao)
        alt LRCLIB com tempos
            S->>DB: letra + sincronizada, LRCLIB
        else faixa do Jamendo
            S->>J: letra(idExterno)
            alt o artista enviou letra
                S->>DB: letra, JAMENDO
            else só o texto do LRCLIB
                S->>DB: letra, LRCLIB
            else nada
                S->>DB: letraBuscada = true (sem letra)
            end
        end
        Note over S,DB: falha de rede e nada achado: não grava, a próxima visita tenta de novo
    end
    API-->>FE: 200 { letra, origem: "PUBLICADOR" | "LRCLIB" | "JAMENDO" | "TRANSCRICAO" | null, sincronizada }
```

- LRCLIB: `/get` com título, artista e duração; sem duração, `/search` e o primeiro resultado com letra. Faixa instrumental conta como sem letra.
- A gravação só acontece se a música continua sem letra e sem busca: nunca sobrescreve a letra que quem publicou acabou de salvar.
- Página da música: o texto da letra e o crédito ("Letra do LRCLIB, base aberta de letras." com link, "Letra enviada pelo artista ao Jamendo." ou, para `TRANSCRICAO`, "Letra reconhecida automaticamente a partir do áudio; pode ter erros."). Sem letra: "Letra indisponível para esta música."
- Tocando agora: com `sincronizada`, cada verso aparece na hora em que é cantado (formato LRC lido por `pages/tocando/lrc.ts`): o verso atual em âmbar, os já cantados mais apagados, e a caixa rola sozinha para mantê-lo à vista. Sem tempos, o texto inteiro.
- Quem publica pode digitar ou corrigir a letra a qualquer momento (edição da música); isso troca a origem para `PUBLICADOR` e apaga os tempos de uma letra buscada antes. Apagar a letra libera a busca automática de novo.

## Cifras e partituras

Só músicas publicadas têm materiais. Cada material é um arquivo (PDF ou imagem) de um **tipo** (`CIFRA` ou `PARTITURA`) para um **instrumento**. No máximo um por música + tipo + instrumento.

**Enviar** (dono): `POST /api/musicas/{id}/materiais` multipart `{ tipo, instrumento, arquivo }`. Repetido → 409 "Já existe uma cifra de violão nesta música. Remova a atual para enviar outra." Música do Jamendo → 403.
**Remover** (dono): `DELETE /api/musicas/{id}/materiais/{materialId}`.
**Listar** (público): `GET /api/musicas/{id}/materiais` → `{ cifras: [Material], partituras: [Material] }`, cada item com `id`, `instrumento` (valor e rótulo), `mimeType`, `url` (`/api/materiais/{id}/arquivo`) e `preferido: boolean`.

### Regra do material preferido

Fica no `MaterialService` (uma única implementação, usada pela listagem e pelo detalhe da música):

1. Para cada tipo, se o usuário logado tem instrumento principal e existe material daquele tipo para esse instrumento, ele é o preferido.
2. Senão, o preferido é o primeiro enviado daquele tipo (menor `criadoEm`).
3. Sem materiais daquele tipo: nenhum preferido.
4. Visitante sem login: regra 2.

## Tela (abas na página da música e no "tocando agora")

- **Letra**: texto com entrelinha larga (`letra` em [DESIGN.md](DESIGN.md)).
- **Cifra** / **Partitura**: abre o preferido. Imagem aparece inteira, com zoom ao tocar; PDF aparece num `<iframe>` com link "Abrir em nova aba". Acima: "Cifra de violão, seu instrumento principal" (ou "Cifra de piano. Não há de violão nesta música."), e um seletor com os outros instrumentos disponíveis.
- Aba sem material: "Esta música ainda não tem cifra." Para o dono: botão "Enviar cifra".
- Na edição da música (dono): lista de materiais com instrumento e tipo, remover, e formulário de envio.

## Testes mínimos

- Regra do preferido: com instrumento que tem material; com instrumento sem material (cai no primeiro); sem login.
- LRCLIB simulado: achou grava `LRCLIB`; 404 grava sem letra e não consulta de novo; exceção não marca `letraBuscada`.
- Material duplicado → 409; em música do Jamendo → 403.
