# NIGHTRIDE

Plataforma web para ouvir, organizar e publicar músicas, com letra, cifra e partitura junto do áudio. O app inteiro se passa dentro de um ônibus à noite: buscar é olhar o mapa da linha, ouvir é olhar pela janela, e as luzes da cidade pulsam no ritmo da música. O acervo mistura músicas publicadas pelos usuários com músicas do [Jamendo](https://www.jamendo.com) (licença Creative Commons). As letras vêm de quem publica ou do [LRCLIB](https://lrclib.net).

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
| [Transcrição de letras](../ferramentas/transcricao/README.md) | Fluxo offline que reconhece a letra do áudio (Whisper) e grava no banco com origem `TRANSCRICAO` |


## Requisitos

- JDK 25
- Node.js 24 e npm
- PostgreSQL 16 ou mais novo (o instalador oficial já traz o pgAdmin)
- Uma chave gratuita da Jamendo API (`client_id`), criada em <https://devportal.jamendo.com>
- Opcional: Python 3.10+ com `pip install faster-whisper "av<16"`, para reconhecer a letra ao publicar. Sem ele, só a marcação à mão. Baixe o modelo antes, para o primeiro download não consumir o limite de 10 min da análise: `python -c "from faster_whisper import WhisperModel; WhisperModel('small')"`.
- Maven não precisa estar instalado: o projeto usa o Maven Wrapper (`mvnw`)

## Como rodar

### 1. Banco de dados

Crie o banco no pgAdmin ou no `psql`:

```sql
CREATE DATABASE musica;
```

As tabelas são criadas pelo Hibernate ao subir a API (`spring.jpa.hibernate.ddl-auto=update`).

### 2. Backend

Copie o modelo de configuração e preencha com seus dados (senha do PostgreSQL, segredo do JWT, `client_id` da Jamendo):

```powershell
cd backend
Copy-Item .env.example .env
```

O `backend/.env` fica fora do git e é lido toda vez que a API sobe, então não é preciso definir variáveis no terminal. Formato `CHAVE=valor`, sem aspas. Uma variável de ambiente definida no terminal (`$env:DB_PASSWORD = "..."`) tem prioridade sobre o valor do `.env`.

Depois, ainda em `backend/`:

```powershell
./mvnw spring-boot:run
```

A API sobe em `http://localhost:8080`. Os arquivos enviados ficam em `backend/storage/` (configurável por `STORAGE_DIR`).

Para o reconhecimento da letra (opcional), o `.env` aceita `WHISPER_PYTHON` (executável do Python que tem o `faster-whisper`; padrão `python`), `WHISPER_MODELO` (padrão `small`; o modelo é baixado na primeira vez) e `WHISPER_SCRIPT` (padrão `../ferramentas/transcricao/reconhecer.py`, relativo a `backend/`).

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

Se faltar alguma variável no `backend/.env`, a API não sobe e aparece "Could not resolve placeholder". O `.env` só é procurado na pasta de onde o `mvnw` é executado, por isso rode-o de dentro de `backend/`.

Os testes do backend usam um banco H2 em memória; não precisam do PostgreSQL.

## Estrutura

```
/
├── backend/     API Spring Boot (config, controller, service, repository, model, ...)
├── frontend/    SPA React + Vite + TypeScript
└── docs/        Esta documentação
```

Detalhes em [ARCHITECTURE.md](ARCHITECTURE.md).
