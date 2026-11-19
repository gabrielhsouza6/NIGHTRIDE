# Fluxo: letra, cifra e partitura

**Ciclo 2.** Ler a letra (do publicador ou do LRCLIB), ver cifras e partituras e escolher automaticamente as do instrumento principal do usuário.

## Letra

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as MusicaController
    participant S as LetraService
    participant L as LrclibClient
    participant DB as PostgreSQL
    FE->>API: GET /api/musicas/{id}/letra
    API->>S: obterLetra(id)
    alt letraBuscada = true
        S-->>API: letra (ou vazia)
    else ainda não buscada
        S->>L: get(titulo, artista, duracao)
        alt achou
            L-->>S: plainLyrics
            S->>DB: letra, letraOrigem = LRCLIB, letraBuscada = true
        else 404 nas duas consultas
            S->>DB: letraBuscada = true (sem letra)
        else LRCLIB fora do ar
            S-->>API: sem letra, letraBuscada continua false
        end
    end
    API-->>FE: 200 { letra: "..." | null, origem: "PUBLICADOR" | "LRCLIB" | null }
```

- Consulta ao LRCLIB: `/get` com título, artista e duração; se 404, `/search` com título e artista e usa o primeiro resultado.
- Letra do LRCLIB mostra "Letra: LRCLIB" embaixo. Sem letra: "Letra indisponível para esta música."
- O publicador pode digitar ou corrigir a letra a qualquer momento (edição da música); isso troca a origem para `PUBLICADOR`.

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
