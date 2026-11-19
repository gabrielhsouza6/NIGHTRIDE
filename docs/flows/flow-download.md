# Fluxo: download

**Ciclo 3.** Baixar o arquivo de áudio de uma música, quando permitido.

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant API as MusicaController
    participant S as DownloadService
    participant FS as Disco / Jamendo
    U->>FE: "Baixar"
    FE->>API: GET /api/musicas/{id}/download (Bearer)
    API->>S: baixar(usuarioId, id)
    alt permiteDownload = false
        S-->>API: ProibidoException
        API-->>FE: 403 "Quem publicou esta música não permite download."
    else PUBLICADA
        S->>FS: lê storage/audio/<uuid>
    else JAMENDO
        S->>FS: GET downloadUrl
    end
    API-->>FE: 200 Content-Disposition: attachment; filename="Artista - Título.mp3"
    FE->>FE: fetch → Blob → link temporário → clique
```

## Regras

- Exige login (o frontend usa `fetch` com o token e salva o `Blob`, porque um link comum não envia o cabeçalho `Authorization`).
- `PUBLICADA`: respeita `permiteDownload` escolhido por quem publicou. O próprio publicador sempre pode baixar.
- `JAMENDO`: respeita `audiodownload_allowed`; usa `downloadUrl`. Jamendo fora do ar → 502.
- Nome do arquivo: `Artista - Título.ext`, sem caracteres inválidos para nome de arquivo.
- O detalhe da música traz `podeBaixar` (calculado no service: `permiteDownload` ou o usuário é o publicador). O botão "Baixar" só aparece quando `podeBaixar` é true; a mesma regra é conferida no download.
- Música do Jamendo baixada: a tela lembra a licença ("Licença {licencaNome}. Dê crédito a {artista} se usar.").

## Testes mínimos

- Download com `permiteDownload = false` por outro usuário → 403; pelo publicador → 200.
- Cabeçalho `Content-Disposition` com nome limpo.
