# Fluxo: perfil e instrumento principal

**Ciclo 2.** Perfil público, edição de dados e escolha do instrumento principal (que define a cifra/partitura mostrada, ver [flow-lyrics-sheets.md](flow-lyrics-sheets.md)).

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant API as UsuarioController
    participant S as UsuarioService
    participant DB as PostgreSQL
    U->>FE: /configuracoes, escolhe "Violão"
    FE->>API: PUT /api/usuarios/eu { nomeExibicao, bio, instrumentoPrincipal: "VIOLAO" }
    API->>S: atualizarPerfil(usuarioId, dto)
    S->>DB: UPDATE usuarios
    API-->>FE: 200 UsuarioResponse
    FE->>FE: atualiza AuthContext (vale na hora para cifras/partituras)
```

## Regras

- `instrumentoPrincipal`: um valor de `Instrumento` ou `null` (opção "Nenhum" na tela).
- `GET /api/instrumentos` → `[{ valor: "VIOLAO", rotulo: "Violão" }, …]` para montar o seletor.
- Foto: `PUT /api/usuarios/eu/foto` (multipart, JPEG/PNG/WebP até 5 MB) substitui a anterior e apaga o arquivo antigo. `GET /api/usuarios/{username}/foto` é público; sem foto → 404 e o frontend mostra as iniciais.
- Username e e-mail não mudam neste projeto.
- `GET /api/usuarios/{username}` → `PerfilResponse`: `username`, `nomeExibicao`, `bio`, `instrumentoPrincipal` (rótulo), `seguidores`, `seguindo`, `euSigo`, `musicasPublicadas` (até 20, mais recentes), `playlistsPublicas`.

## Telas

- `/perfil/:username`: foto, nome, @username, instrumento ("Toca violão" ou nada), contagens, botão Seguir/Seguindo (não aparece no próprio perfil; no próprio aparece "Editar perfil"), abas Músicas / Playlists.
- `/configuracoes`: nome, bio, foto, instrumento principal com explicação curta: "Mostramos a cifra e a partitura deste instrumento quando a música tiver."

## Testes mínimos

- Atualizar instrumento para `null` funciona e grava nulo.
- Perfil de outro usuário não traz playlists privadas.
