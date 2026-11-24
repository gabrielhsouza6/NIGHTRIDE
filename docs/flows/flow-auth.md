# Fluxo: autenticação

**Ciclo 1.** Cadastro, login e sessão. Basic Auth só para trocar usuário e senha por um JWT; todas as outras chamadas usam o JWT.

## Cadastro

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant API as AuthController
    participant S as UsuarioService
    participant DB as PostgreSQL
    U->>FE: preenche nome, username, e-mail, senha
    FE->>API: POST /api/auth/registrar
    API->>API: @Valid RegistroRequest
    API->>S: registrar(dto)
    S->>DB: username ou e-mail já existem?
    alt já existe
        S-->>API: ConflitoException
        API-->>FE: 409 { campos: { username: "Este nome de usuário já está em uso." } }
    else livre
        S->>S: BCrypt na senha
        S->>DB: INSERT usuarios
        API-->>FE: 201 UsuarioResponse
        FE->>API: login automático (fluxo abaixo)
    end
```

**Entrada** `RegistroRequest`: `nomeExibicao` (1–60), `username` (3–30, `[a-z0-9_.]`), `email`, `senha` (8–72).
O username é gravado em minúsculas.

## Login

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant SEC as Cadeia Basic
    participant API as AuthController
    participant JWT as TokenService
    FE->>SEC: POST /api/auth/login<br/>Authorization: Basic base64(username:senha)
    SEC->>SEC: CustomUserDetailsService + BCrypt
    alt credenciais erradas
        SEC-->>FE: 401 "Usuário ou senha incorretos."
    else ok
        SEC->>API: autenticado
        API->>JWT: gerar(usuario)
        JWT-->>API: token HS256, sub = id, expira em 24 h
        API-->>FE: 200 { token, expiraEm, usuario }
        FE->>FE: guarda token no localStorage, AuthContext
    end
```

- O login aceita username ou e-mail no campo de usuário.
- O frontend monta o cabeçalho Basic a partir do formulário; a senha não é guardada.
- Entrou: o ônibus dá a partida, um som curto (~2,5 s) de motor diesel pegando, sintetizado no navegador (`cena/somPartida.ts`, sem arquivo de áudio). O som é preparado no clique de "Entrar" (os navegadores só liberam áudio num gesto) e só toca se o login der certo; senha errada não faz som.

## Requisições autenticadas e sessão

- O cliente HTTP envia `Authorization: Bearer <token>` em toda chamada.
- `GET /api/auth/eu` restaura o usuário ao recarregar a página.
- Resposta 401 em qualquer chamada: o frontend limpa o token e leva para `/entrar`, guardando a rota de origem para voltar depois.
- Sair: o frontend apaga o token e para o player. Não há chamada à API (JWT sem estado).

## Telas

- `/entrar`: usuário (ou e-mail), senha, "Entrar", link "Criar conta".
- `/cadastrar`: nome, username, e-mail, senha, "Criar conta".
- Erros por campo embaixo de cada campo; erro de login no topo do formulário.

## Testes mínimos

- Registrar com username repetido → 409.
- Login com senha errada → 401; com senha certa → token válido que abre `/api/auth/eu`.
- Rota protegida sem token → 401; com token expirado → 401.
