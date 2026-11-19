# Plataforma de música (nome a definir)

Plataforma web para ouvir, organizar e publicar músicas, com letra, cifra e partitura junto do áudio. O acervo mistura músicas publicadas pelos usuários com músicas do [Jamendo](https://www.jamendo.com) (licença Creative Commons). As letras vêm de quem publica ou do [LRCLIB](https://lrclib.net).

Trabalho final de disciplina: frontend React, API Spring Boot e banco PostgreSQL.

## Documentação

| Documento | Conteúdo |
|---|---|
| [PRODUCT.md](PRODUCT.md) | O que é o produto, para quem e por quê |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Estrutura do sistema: pastas, camadas, modelo de dados, API, integrações |
| [DESIGN.md](DESIGN.md) | Design visual: mundo "Janela do ônibus", cores, tipografia, componentes, telas |
| [SYSTEM.md](SYSTEM.md) | Regras e padrões: código, validação, erros, segurança, testes, git |
| [CREDITS.md](CREDITS.md) | Conteúdo e software de terceiros |
| [flow-index.md](flow-index.md) | Fluxo geral do sistema e índice dos fluxos por funcionalidade |


## Requisitos

- JDK 25
- Node.js 24 e npm
- PostgreSQL 16 ou mais novo (o instalador oficial já traz o pgAdmin)
- Uma chave gratuita da Jamendo API (`client_id`), criada em <https://devportal.jamendo.com>
- Maven não precisa estar instalado: o projeto usa o Maven Wrapper (`mvnw`)

## Como rodar

### 1. Banco de dados

Crie o banco no pgAdmin ou no `psql`:

```sql
CREATE DATABASE musica;
```

As tabelas são criadas pelo Hibernate ao subir a API (`spring.jpa.hibernate.ddl-auto=update`).

### 2. Backend

Defina as variáveis de ambiente (no PowerShell):

```powershell
$env:DB_URL = "jdbc:postgresql://localhost:5432/musica"
$env:DB_USER = "postgres"
$env:DB_PASSWORD = "sua-senha"
$env:JWT_SECRET = "uma-frase-longa-com-pelo-menos-32-caracteres"
$env:JAMENDO_CLIENT_ID = "seu-client-id"
```

Depois:

```powershell
cd backend
./mvnw spring-boot:run
```

A API sobe em `http://localhost:8080`. Os arquivos enviados ficam em `backend/storage/` (configurável por `STORAGE_DIR`).

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Abra `http://localhost:5173`. Em desenvolvimento, o Vite repassa `/api` para a porta 8080, então frontend e API ficam na mesma origem (necessário para o visual do "tocando agora" ler o áudio).

### 4. Testes

Rode cada bloco a partir da raiz do projeto:

```powershell
cd backend; ./mvnw test
cd ..\frontend; npm test
```

As variáveis `$env:` valem só para a janela do PowerShell em que foram definidas: defina-as no mesmo terminal que roda o `mvnw`. Se faltar alguma, aparece "Could not resolve placeholder".

Os testes do backend usam um banco H2 em memória; não precisam do PostgreSQL.

## Estrutura

```
/
├── backend/     API Spring Boot (config, controller, service, repository, model, ...)
├── frontend/    SPA React + Vite + TypeScript
└── docs/        Esta documentação
```

Detalhes em [ARCHITECTURE.md](ARCHITECTURE.md).
