# Fluxo: seguir perfis

**Ciclo 2.** Seguir e deixar de seguir outros usuários e ver as novas publicações de quem se segue.

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant API as UsuarioController
    participant S as SeguirService
    participant DB as PostgreSQL
    U->>FE: "Seguir" no perfil de @ana
    FE->>API: PUT /api/usuarios/ana/seguir
    API->>S: seguir(meuId, "ana")
    S->>S: é o próprio usuário? → 400
    S->>DB: INSERT seguidores (se ainda não existir)
    API-->>FE: 204
    FE->>FE: botão vira "Seguindo", contagem +1
```

## Regras

- `PUT` e `DELETE /api/usuarios/{username}/seguir` são idempotentes.
- Seguir a si mesmo → 400 "Você não pode seguir a si mesmo."
- `GET /api/usuarios/{username}/seguidores` e `/seguindo` → listas paginadas de `{ username, nomeExibicao, fotoUrl, euSigo }`.
- **Novidades**: `GET /api/feed?page=` → músicas publicadas por quem eu sigo, da mais nova para a mais antiga, com o publicador. Sem ninguém seguido: lista vazia.

## Telas

- Botão Seguir/Seguindo no perfil (no hover de "Seguindo": "Deixar de seguir").
- Contagens de seguidores/seguindo no perfil abrem as listas.
- Início, seção "Novidades de quem você segue". Vazia: "Siga pessoas para ver o que elas publicam."

## Testes mínimos

- Seguir duas vezes mantém uma relação; seguir a si mesmo → 400.
- Feed só traz músicas de quem eu sigo, em ordem de publicação.
