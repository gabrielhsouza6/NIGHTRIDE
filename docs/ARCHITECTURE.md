# Arquitetura

Visão da estrutura do sistema: como as partes se dividem, onde cada regra mora e como os dados circulam. Regras de código e padrões estão em [SYSTEM.md](SYSTEM.md); o passo a passo de cada funcionalidade, nos arquivos `flow-*.md` (índice em [flow-index.md](flow-index.md)).

## 1. Visão geral

```mermaid
flowchart LR
    U["Navegador<br/>(SPA React)"] -->|"/api (JSON, JWT)"| API["API Spring Boot"]
    U -->|"/api/.../audio (stream)"| API
    API --> DB[("PostgreSQL")]
    API --> FS[["Disco local<br/>storage/"]]
    API -->|"busca, áudio, download"| J["Jamendo API"]
    API -->|"letras"| L["LRCLIB"]
```

- O navegador só conversa com a nossa API. Jamendo e LRCLIB são chamados pelo backend: a chave do Jamendo fica no servidor, o áudio externo chega na mesma origem do frontend (o visualizador precisa disso) e toda música, externa ou publicada, vira uma linha da tabela `musicas`.
- Em desenvolvimento, o Vite (porta 5173) repassa `/api` para a API (porta 8080).

## 2. Repositório

```
/
├── backend/
│   ├── mvnw, mvnw.cmd, pom.xml
│   └── src/
│       ├── main/java/com/projeto/musica/
│       │   ├── MusicaApplication.java
│       │   ├── config/        segurança, JWT, CORS, propriedades, clientes HTTP, relógio (fuso do painel)
│       │   ├── controller/    endpoints REST e tratamento global de erros
│       │   ├── service/       regras de negócio e transações
│       │   ├── repository/    interfaces Spring Data JPA
│       │   ├── model/         entidades JPA e enums
│       │   ├── dto/           records de entrada e saída da API
│       │   ├── integracao/    clientes do Jamendo e do LRCLIB
│       │   └── exception/     exceções de negócio
│       ├── main/resources/application.properties
│       └── test/              testes (H2 em memória)
├── frontend/
│   ├── package.json, vite.config.ts, index.html
│   └── src/
│       ├── api/          cliente HTTP e funções por recurso
│       ├── auth/         contexto de sessão (token, usuário)
│       ├── player/       contexto do player, fila, elemento <audio>, ritmo (análise do áudio)
│       ├── cena/         o ônibus: lugares por rota, janela, paisagem em canvas
│       ├── pages/        uma pasta por tela
│       ├── components/   componentes compartilhados (placa de LED, barra do player, cartões, controles)
│       ├── styles/       tokens.css (DESIGN.md) e estilos globais
│       └── main.tsx, App.tsx (rotas)
└── docs/
```

Pacote Java: `com.projeto.musica`.

## 3. Backend

### 3.1 Camadas

As cinco pastas da especificação da disciplina, mais três de apoio:

| Pasta | Responsabilidade | Não faz |
|---|---|---|
| `config` | `SecurityConfig` (duas cadeias de filtros), geração/validação de JWT, CORS, `@ConfigurationProperties` (`app.storage`, `app.jwt`, `app.jamendo`), beans de `RestClient` | regra de negócio |
| `controller` | `@RestController`: lê parâmetros, valida DTOs com `@Valid`, chama um service, devolve `ResponseEntity` com o status certo. `ErroHandler` (`@RestControllerAdvice`) converte exceções no formato de erro padrão | acessar repository, decidir regra |
| `service` | Regras, autorização por dono, `@Transactional`, montagem de DTOs de saída. Não conhece HTTP (sem `HttpServletRequest`, sem `ResponseEntity`) | SQL, detalhes de HTTP |
| `repository` | `JpaRepository` e query methods/`@Query` | regra |
| `model` | Entidades `@Entity` e enums | lógica além de invariantes simples |
| `dto` | `record`s de entrada (com Bean Validation) e saída. Entidades nunca saem pela API | |
| `integracao` | `JamendoClient` e `LrclibClient`: chamam as APIs externas e devolvem objetos próprios (não JSON cru) | gravar no banco |
| `exception` | `NaoEncontradoException`, `ProibidoException`, `ConflitoException`, `ArquivoInvalidoException`, `ServicoExternoException` | |

Fluxo de uma requisição:

```mermaid
sequenceDiagram
    participant C as Cliente
    participant F as Filtros de segurança
    participant Ct as Controller
    participant S as Service
    participant R as Repository
    participant DB as PostgreSQL
    C->>F: HTTP + Authorization: Bearer <jwt>
    F->>F: valida JWT, define usuário autenticado
    F->>Ct: requisição autenticada
    Ct->>Ct: @Valid no DTO de entrada
    Ct->>S: chamada com DTO + id do usuário
    S->>R: consultas / gravações (@Transactional)
    R->>DB: SQL
    S-->>Ct: DTO de saída
    Ct-->>C: ResponseEntity (status + JSON)
```

### 3.2 Segurança

- **Basic Auth só no login.** `POST /api/auth/login` usa uma cadeia de filtros com `httpBasic()`: o Spring valida usuário e senha (BCrypt, `CustomUserDetailsService`) e o controller devolve um JWT.
- **JWT no resto.** As demais rotas usam `oauth2ResourceServer().jwt()` (Spring Security, `spring-boot-starter-oauth2-resource-server`), com `NimbusJwtEncoder`/`NimbusJwtDecoder` e chave HMAC (HS256) vinda de `JWT_SECRET`. O token carrega `sub` = id do usuário, `username` e expira em 24 horas. Sem refresh token: expirou, entra de novo.
- Sessões `STATELESS`, CSRF desligado (API sem cookie).
- CORS liberado só para `http://localhost:5173` (configurável).
- `X-Frame-Options: SAMEORIGIN` (o padrão do Spring Security é `DENY`), para a partitura em PDF abrir num `<iframe>` da própria aplicação.
- **Rotas públicas** (sem token):
  - `POST /api/auth/registrar`
  - `GET /api/musicas/{id}` (página pública da música, usada no compartilhamento)
  - `GET /api/musicas/{id}/audio`, `/capa`, `/video`, `/letra`, `/materiais`
  - `GET /api/materiais/{id}/arquivo`, `GET /api/usuarios/{username}/foto`
  - O áudio precisa ser público porque `<audio src>` não envia o cabeçalho `Authorization`. Todo conteúdo de música é público por natureza; nada privado passa por essas rotas.
- Autorização por dono (editar música, mexer em playlist) é feita no service, que lança `ProibidoException` (403).

### 3.3 Modelo de dados

```mermaid
erDiagram
    USUARIO ||--o{ MUSICA : publica
    USUARIO ||--o{ PLAYLIST : possui
    USUARIO ||--o{ REPRODUCAO : ouve
    USUARIO ||--o{ FAVORITO : marca
    USUARIO ||--o{ PLAYLIST_FAVORITA : favorita
    MUSICA ||--o{ FAVORITO : recebe
    PLAYLIST ||--o{ PLAYLIST_FAVORITA : recebe
    USUARIO }o--o{ USUARIO : segue
    MUSICA ||--o{ MATERIAL : tem
    MUSICA ||--o{ REPRODUCAO : recebe
    PLAYLIST ||--o{ PLAYLIST_ITEM : contem
    MUSICA ||--o{ PLAYLIST_ITEM : aparece_em
```

**`Usuario`** (`usuarios`)

| Campo | Tipo | Regras |
|---|---|---|
| id | Long | PK |
| username | String | único, 3–30, `[a-z0-9_.]` |
| email | String | único, e-mail válido |
| senhaHash | String | BCrypt |
| nomeExibicao | String | 1–60 |
| bio | String | até 300, opcional |
| fotoPath | String | opcional |
| instrumentoPrincipal | `Instrumento` | opcional (nulo = nenhum) |
| criadoEm | Instant | |
| seguindo | `Set<Usuario>` | `@ManyToMany`, tabela `seguidores (seguidor_id, seguido_id)` |

**`Favorito`** (`favoritos`): id, usuario, musica, criadoEm; único por (`usuario`, `musica`). É entidade (e não `@ManyToMany`) porque a lista de favoritas sai da mais recente para a mais antiga.

**`Musica`** (`musicas`)

| Campo | Tipo | Regras |
|---|---|---|
| id | Long | PK |
| origem | `Origem` | `PUBLICADA` ou `JAMENDO` |
| idExterno | String | id da faixa no Jamendo; único junto com `origem` |
| publicador | Usuario | obrigatório se `PUBLICADA`, nulo se `JAMENDO` |
| titulo | String | 1–120 |
| artista | String | 1–120 (`PUBLICADA`: informado; padrão = nome de exibição) |
| genero | `Genero` | obrigatório (`OUTRO` quando não reconhecido) |
| duracaoSegundos | Integer | |
| audioPath / audioUrl | String | `PUBLICADA` usa `audioPath` (disco); `JAMENDO` usa `audioUrl` |
| capaPath / capaUrl | String | opcionais, mesma lógica |
| videoPath | String | opcional, só `PUBLICADA` |
| letra | Text | até 20.000 caracteres, opcional |
| letraOrigem | `LetraOrigem` | `PUBLICADOR`, `LRCLIB`, `JAMENDO`, `TRANSCRICAO` ou nulo |
| letraSincronizada | Text | a letra com tempo por palavra (LRC estendido) ou por verso, quando a fonte tem; opcional |
| letraBuscada | boolean | a busca automática de letra já foi feita (evita buscar de novo) |
| permiteDownload | boolean | `PUBLICADA`: escolhido por quem publicou (padrão true). `JAMENDO`: `audiodownload_allowed` |
| downloadUrl | String | só `JAMENDO` |
| licencaUrl | String | só `JAMENDO` (link Creative Commons) |
| criadoEm | Instant | nas publicadas, a data de publicação (ordem "Mais recentes") |
| lancadaEm | LocalDate | só `JAMENDO`: `releasedate` da faixa (ordem "Mais recentes") |
| etiquetas | String(500) | só `JAMENDO`: gêneros, clima e instrumentos do `musicinfo`, em minúsculas, separados por vírgula (recomendação) |
| andamento | String(12) | só `JAMENDO`: `speed` (verylow a veryhigh). Texto, sem CHECK no banco |
| voz | String(14) | só `JAMENDO`: `vocal` ou `instrumental` |
| noPainel | boolean | padrão true (`no_painel`, `default true` no banco): conta nos números do painel do artista; só faz sentido em `PUBLICADA` |

**`Material`** (`materiais`): cifra ou partitura de uma música.

| Campo | Tipo | Regras |
|---|---|---|
| id | Long | PK |
| musica | Musica | só `PUBLICADA` |
| tipo | `TipoMaterial` | `CIFRA` ou `PARTITURA` |
| instrumento | `Instrumento` | obrigatório |
| arquivoPath, mimeType | String | PDF, JPEG, PNG ou WebP |
| criadoEm | Instant | define o "primeiro enviado" |
| | | único por (`musica`, `tipo`, `instrumento`) |

**`Playlist`** (`playlists`): id, nome (1–80), descricao (até 300), dono (Usuario), publica (boolean, padrão false), criadoEm.
**`PlaylistItem`** (`playlist_itens`): id, playlist, musica, posicao (int). A mesma música pode aparecer mais de uma vez.
**`PlaylistFavorita`** (`playlists_favoritas`): id, usuario, playlist, criadoEm; único por (`usuario`, `playlist`). Só playlists públicas de outras pessoas. Quando a playlist fica privada, a favoritação fica guardada e some da lista.
**`Reproducao`** (`reproducoes`): id, usuario, musica, tocadaEm, completa (boolean, padrão false: a pessoa ouviu 90% da duração). Alimenta histórico, recomendação e painel; a coluna `completa` alimenta os minutos ouvidos.

**Enums**

- `Instrumento`: `VIOLAO`, `GUITARRA`, `BAIXO`, `TECLADO`, `PIANO`, `BATERIA`, `VOZ`, `UKULELE`, `CAVAQUINHO`, `SAXOFONE`, `FLAUTA`, `VIOLINO`. Cada um com rótulo em pt-BR.
- `Genero`: `POP`, `ROCK`, `ELETRONICA`, `HIPHOP`, `JAZZ`, `CLASSICA`, `FOLK`, `METAL`, `REGGAE`, `BLUES`, `SOUL`, `LATINA`, `AMBIENTE`, `TRILHA_SONORA`, `OUTRO`. Cada um com rótulo em pt-BR e a tag correspondente do Jamendo (`pop`, `rock`, `electronic`, `hiphop`, `jazz`, `classical`, `folk`, `metal`, `reggae`, `blues`, `soul`, `latin`, `ambient`, `soundtrack`).
- `Origem`, `LetraOrigem`, `TipoMaterial` como acima.

Exclusão: apagar uma música publicada apaga seus arquivos, materiais, itens de playlist, reproduções e favoritos (cascata no service, dentro de uma transação). Músicas do Jamendo não são apagadas. Apagar uma playlist apaga também as favoritações dela.

### 3.4 Armazenamento de arquivos

- Pasta raiz `app.storage.dir` (padrão `./storage`), com subpastas `audio/`, `capas/`, `videos/`, `materiais/`, `fotos/` e `analises/` (cópias temporárias do áudio que está sendo analisado; ver 3.6, análise da letra).
- Nome do arquivo no disco: UUID + extensão; o nome original não é usado no caminho.
- Um único `ArmazenamentoService` valida (tipo e tamanho), grava, lê e apaga arquivos. Nenhum outro código toca o disco.

| Tipo | Formatos | Tamanho máximo |
|---|---|---|
| Áudio | MP3, OGG, WAV, M4A | 20 MB |
| Capa / foto | JPEG, PNG, WebP | 5 MB |
| Vídeo | MP4, WebM | 100 MB |
| Cifra / partitura | PDF, JPEG, PNG, WebP | 10 MB |

- A validação confere extensão e `Content-Type` contra a lista acima. Os arquivos são servidos com o `mimeType` gravado e `X-Content-Type-Options: nosniff`.
- `spring.servlet.multipart.max-file-size=100MB` e `max-request-size=130MB`; o limite por tipo é conferido no service.

### 3.5 Integrações externas

**Jamendo** (`JamendoClient`, base `https://api.jamendo.com/v3.0`, `client_id` de `JAMENDO_CLIENT_ID`)

- Busca: `GET /tracks/?client_id=…&format=json&limit=20&offset=…&search=<termo>&include=musicinfo&audioformat=mp32&order=…`. O `offset` é livre (a busca intercalada avança só o que usou) e `order` segue a ordem pedida (`popularity_total`, `name`, `releasedate_desc`; relevância usa a ordem padrão, porque `order=relevance` volta vazio).
- Por gênero (recomendação): `GET /tracks/?…&tags=<tag>&order=popularity_week&limit=20`.
- Campos usados: `id`, `name`, `artist_name`, `duration`, `audio`, `audiodownload`, `audiodownload_allowed`, `image`, `license_ccurl`, `musicinfo.tags.genres`.
- **Importação na busca:** cada faixa retornada é gravada ou atualizada em `musicas` (`origem = JAMENDO`, chave `idExterno`) antes de responder. Assim toda música tem um `id` nosso, e favoritos, playlists, reproduções e recomendação tratam as duas origens do mesmo jeito.
- Gênero: primeira tag de `musicinfo.tags.genres` que existir em `Genero`; senão `OUTRO`.
- Áudio e download: a API busca o `audioUrl`/`downloadUrl` do Jamendo e repassa o conteúdo ao navegador pelo nosso endpoint (mesma origem, necessário para o visualizador). O cabeçalho `Range` é repassado, para permitir avançar na música.
- Falha ou lentidão (timeout de 5 s): a busca responde só com o acervo local e `externoIndisponivel: true`; nunca vira erro 500.
- Limite gratuito informado: cerca de 35.000 requisições por mês, o que basta para o projeto.

**LRCLIB** (`LrclibClient`, base `https://lrclib.net/api`, configurável por `app.lrclib.base-url`, sem chave)

- Com duração: `GET /get?track_name=…&artist_name=…&duration=…` (só aceita a faixa com duração parecida, o que evita a letra de outra versão); 404 = não tem. Sem duração: `GET /search?track_name=…&artist_name=…` e usa o primeiro resultado com letra.
- Usa `plainLyrics` e `syncedLyrics` (letra com tempo por verso, formato LRC); faixa `instrumental` conta como sem letra. Envia `User-Agent: NIGHTRIDE/1.0 (projeto academico)`, sem dados pessoais.

**Letra da música** (`LetraService`). A de quem publicou vem sempre primeiro. Sem ela, a letra é procurada uma vez por música e guardada (`letraBuscada`), nesta ordem:

1. LRCLIB com tempos (permite destacar o verso cantado no "tocando agora"). O leitor de LRC aceita também o LRC estendido (`<mm:ss.xx>` por palavra); sem tempos por palavra, eles são estimados pelo tamanho de cada palavra;
2. a letra que o artista enviou ao Jamendo (`JamendoClient.letra`, `/tracks/?id=…&include=lyrics`; cerca de metade das faixas populares tem);
3. LRCLIB só com texto.

Numa amostra de 30 faixas populares do Jamendo, o LRCLIB achou 18 (12 com tempos), várias delas sem letra no Jamendo: as duas fontes se completam. Falha de rede sem resultado não marca a busca como feita (a próxima visita tenta de novo). A gravação é um `update` condicionado a "ainda sem letra e sem busca" (`MusicaRepository.gravarLetraBuscada`): nunca sobrescreve a letra que quem publicou acabou de salvar. Nenhuma transação fica aberta durante as chamadas externas.

Esquema: o Hibernate cria a restrição CHECK de `letra_origem` com os valores do enum da época e o `ddl-auto=update` não a refaz; `config/AjustesDeEsquema` a recria na subida com os valores atuais de `LetraOrigem` (hoje `PUBLICADOR`, `LRCLIB`, `JAMENDO`, `TRANSCRICAO`).

**Origem `TRANSCRICAO`** (letra reconhecida do áudio pelo Whisper, com tempo por palavra). Não nasce na busca do `LetraService`: é gravada por um fluxo offline, fora da API, em `ferramentas/transcricao/` (preparar → transcrever no Colab → mesclar → aplicar; veja o README de lá). O `mesclar.py` compara a transcrição com a letra atual e gera um relatório e um `decisoes.csv` para revisão manual; o `aplicar.py` grava só o que foi aprovado, só em músicas `JAMENDO` e só se a letra não mudou desde a exportação. Como a música passa a ter letra, o `LetraService` não a busca de novo. O app mostra o crédito "Letra reconhecida automaticamente a partir do áudio; pode ter erros."

Rede com inspeção de HTTPS (firewall que reassina os certificados, como o FortiGate de algumas redes de faculdade ou empresa): a JVM recusa o certificado e Jamendo e LRCLIB falham com `SunCertPathBuilderException`. A busca continua com o acervo local e a letra fica para a próxima visita. Para usar nessa rede, a autoridade do firewall precisa ser importada no truststore do JDK por quem administra a máquina.

### 3.6 Endpoints

Todos sob `/api`, JSON em pt-BR. Listas paginadas usam `?page=` (tamanho fixo de 20 por página) e devolvem `{conteudo, pagina, totalPaginas, totalItens}`.

| Método e rota | Acesso | Descrição | Fluxo |
|---|---|---|---|
| `POST /auth/registrar` | público | cria conta | [auth](flow-auth.md) |
| `POST /auth/login` | Basic | devolve `{token, expiraEm, usuario}` | [auth](flow-auth.md) |
| `GET /auth/eu` | JWT | usuário logado | [auth](flow-auth.md) |
| `GET /usuarios/{username}` | JWT | perfil público: dados, músicas publicadas, playlists públicas, contagens | [profile](flow-profile.md) |
| `PUT /usuarios/eu` | JWT | nome, bio, instrumento principal | [profile](flow-profile.md) |
| `PUT /usuarios/eu/foto` | JWT | envia foto (multipart) | [profile](flow-profile.md) |
| `GET /usuarios/{username}/foto` | público | foto | [profile](flow-profile.md) |
| `PUT` / `DELETE /usuarios/{username}/seguir` | JWT | seguir / deixar de seguir | [follow](flow-follow.md) |
| `GET /usuarios/{username}/seguidores`, `/seguindo` | JWT | listas | [follow](flow-follow.md) |
| `GET /feed` | JWT | publicações recentes de quem eu sigo | [follow](flow-follow.md) |
| `GET /musicas/busca?q=&genero=&ordem=&local=&jamendo=` | JWT | lista única: publicadas aqui e Jamendo intercaladas na ordem pedida | [search](flow-search.md) |
| `GET /generos`, `GET /instrumentos` | JWT | listas com rótulos | [publish](flow-publish.md) |
| `GET /musicas/{id}` | público | detalhes (com estado de favorito e material preferido quando há token) | [player](flow-player.md) |
| `POST /musicas` | JWT | publica (multipart); `dados` aceita `letra` e `letraSincronizada` (LRC estendido, conferido contra o texto e a duração) | [publish](flow-publish.md) |
| `PUT /musicas/{id}` | JWT, dono | edita dados e arquivos; `letraSincronizada` ausente mantém os tempos guardados se o texto não mudou | [publish](flow-publish.md) |
| `DELETE /musicas/{id}` | JWT, dono | apaga | [publish](flow-publish.md) |
| `GET /musicas/{id}/audio`, `/capa`, `/video` | público | arquivos (áudio com `Range`) | [player](flow-player.md) |
| `POST /musicas/{id}/reproducoes` | JWT | registra uma reprodução; responde `201 { id }` | [player](flow-player.md) |
| `PUT /reproducoes/{id}/completa` | JWT, dono da reprodução | marca a reprodução como escuta completa (90% ouvidos); 204, idempotente | [player](flow-player.md) |
| `GET /historico` | JWT | ouvidas recentemente | [player](flow-player.md) |
| `GET /musicas/{id}/letra` | público | `{ letra, origem, sincronizada }` (busca no LRCLIB e no Jamendo na primeira vez) | [lyrics-sheets](flow-lyrics-sheets.md) |
| `GET /musicas/{id}/materiais` | público | cifras e partituras, com o preferido marcado | [lyrics-sheets](flow-lyrics-sheets.md) |
| `POST /musicas/{id}/materiais` | JWT, dono | envia cifra/partitura | [lyrics-sheets](flow-lyrics-sheets.md) |
| `DELETE /musicas/{id}/materiais/{materialId}` | JWT, dono | remove | [lyrics-sheets](flow-lyrics-sheets.md) |
| `GET /materiais/{id}/arquivo` | público | arquivo da cifra/partitura | [lyrics-sheets](flow-lyrics-sheets.md) |
| `GET /favoritos` | JWT | minhas favoritas | [favorites](flow-favorites.md) |
| `PUT` / `DELETE /favoritos/{musicaId}` | JWT | favoritar / desfavoritar | [favorites](flow-favorites.md) |
| `GET /playlists/minhas`, `POST /playlists` | JWT | listar / criar | [playlists](flow-playlists.md) |
| `GET /playlists/busca?q=` | JWT | playlists públicas | [playlists](flow-playlists.md) |
| `GET` / `PUT` / `DELETE /playlists/{id}` | JWT | ver (dono ou pública) / editar / apagar (dono) | [playlists](flow-playlists.md) |
| `POST /playlists/{id}/musicas` | JWT, dono | adiciona `{musicaId}` | [playlists](flow-playlists.md) |
| `DELETE /playlists/{id}/itens/{itemId}` | JWT, dono | remove item | [playlists](flow-playlists.md) |
| `PUT /playlists/{id}/ordem` | JWT, dono | nova ordem `[itemId…]` | [playlists](flow-playlists.md) |
| `PUT` / `DELETE /playlists/{id}/favorita` | JWT | favoritar / desfavoritar playlist pública de outra pessoa | [playlists](flow-playlists.md) |
| `GET /playlists/favoritas` | JWT | playlists favoritadas que continuam públicas | [playlists](flow-playlists.md) |
| `GET /recomendacoes/continuacao?sementes=&excluir=&quantidade=` | JWT | sugestões para continuar a fila quando ela acaba | [recommendations](flow-recommendations.md) |
| `GET /recomendacoes` | JWT | recomendações do início ("Para você"; planejado) | [recommendations](flow-recommendations.md) |
| `GET /musicas/{id}/download` | JWT | baixa o áudio, se permitido | [download](flow-download.md) |
| `GET /painel` | JWT | números das minhas músicas publicadas | [dashboard](flow-dashboard.md) |
| `PUT /painel/musicas/{id}` | JWT, dono | `{ noPainel }`: conta ou não a música no painel; 204 | [dashboard](flow-dashboard.md) |
| `GET /analises/disponivel` | JWT | `{ disponivel }`: se o reconhecimento da letra está instalado neste servidor | [publish](flow-publish.md) |
| `POST /analises` | JWT | multipart `audio` (mesmos tipos e 20 MB do Publicar) ou `?musicaId=` (sem corpo, usa o áudio guardado de música própria); `201 { id }`; 400 em `campos.audio` se o arquivo for inválido; 403/404 como na edição de música; 503 se o reconhecimento não estiver ativo | [publish](flow-publish.md) |
| `GET /analises/{id}` | JWT, dono | `{ estado, posicaoNaFila, progresso, segundosOuvidos, duracao, palavras[{texto, inicio, fim}], idioma, mensagemErro }`; 404 se não existir, expirou ou é de outra pessoa | [publish](flow-publish.md) |
| `DELETE /analises/{id}` | JWT, dono | cancela e apaga o áudio temporário; 204 | [publish](flow-publish.md) |

**Análise da letra.** O backend chama um processo Python (`ferramentas/transcricao/reconhecer.py`, com `faster-whisper`) que ouve o áudio e devolve as palavras com seus tempos, linha a linha. Só roda uma análise por vez; as demais ficam em fila na ordem de chegada (`posicaoNaFila`). O estado fica em memória e some quando o servidor reinicia. O áudio é copiado para `STORAGE_DIR/analises/<uuid>.<ext>` (nunca se entrega o arquivo guardado da música) e a cópia é apagada na hora quando a análise falha ou é cancelada; quando fica pronta, a cópia e o resultado ficam por 1 hora (ou até o cancelamento) e então são apagados. Músicas do Jamendo não são analisáveis: respondem 403, como na edição. Sem o Python ou o `faster-whisper`, `disponivel` fica `false` e `POST` responde 503; a marcação da letra à mão continua funcionando.

### 3.7 Configuração

`application.properties` lê tudo que muda entre máquinas de variáveis de ambiente, com padrão só para o que não é segredo:

```properties
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/musica}
spring.datasource.username=${DB_USER:postgres}
spring.datasource.password=${DB_PASSWORD}
spring.jpa.hibernate.ddl-auto=update
app.jwt.secret=${JWT_SECRET}
app.jwt.expiracao-horas=24
app.jamendo.client-id=${JAMENDO_CLIENT_ID}
app.storage.dir=${STORAGE_DIR:./storage}
app.cors.origens=http://localhost:5173
app.whisper.python=${WHISPER_PYTHON:python}
app.whisper.modelo=${WHISPER_MODELO:small}
app.whisper.script=${WHISPER_SCRIPT:../ferramentas/transcricao/reconhecer.py}
```

### 3.8 Dependências (pom.xml)

As do projeto de exemplo (`spring-boot-starter-data-jpa`, `-validation`, `-webmvc`, `-security`, `postgresql`, `lombok`, starters de teste) mais:

- `spring-boot-starter-oauth2-resource-server`: validação e geração de JWT pelo próprio Spring Security, sem biblioteca extra nem filtro escrito à mão.
- `com.h2database:h2` (escopo `test`): banco em memória para os testes, porque a máquina de desenvolvimento não tem Docker para subir PostgreSQL de teste.

Chamadas HTTP externas usam o `RestClient` do Spring (já incluído); nenhuma biblioteca de cliente HTTP a mais.

## 4. Frontend

### 4.1 Pilha

React 19 + TypeScript + Vite, React Router para as rotas, `fetch` nativo num cliente fino (`src/api/cliente.ts`), ícones Lucide. Sem biblioteca de estado global: três contextos React bastam.

- **`AuthContext`**: token e `expiraEm` (guardados em `localStorage`), usuário logado, `entrar`, `sair`. O cliente HTTP anexa `Authorization: Bearer` só se o token ainda não expirou; token vencido é descartado antes de sair a requisição. Em rota protegida, 401 limpa a sessão e manda para `/entrar`. Em chamada pública (página da música, áudio, letra, materiais), 401 limpa a sessão e repete a chamada sem token, sem sair da página.
- **`PlayerContext`**: um único `<audio>` montado no topo da árvore (fora das rotas, para a música não parar ao trocar de tela), fila, índice atual, estado (tocando, pausado, carregando, erro), `tocar(musica, fila?)`, `pausar`, `proxima`, `anterior`, `buscarPosicao`. Registra a reprodução quando a música passa de 30 s (ou termina, se for mais curta) e, ao ouvir 90% da duração, marca a escuta completa com `PUT /reproducoes/{id}/completa` (usa o id devolvido pelo registro; falhas são silenciosas).
- **`FavoritosContext`**: guarda a última escolha de favorito por música (`useFavorita`), para o coração do cartão, do player e da página da música ficarem iguais sem recarregar. É descartado ao sair ou ao entrar com outra conta.

### 4.2 Rotas

| Rota | Tela | Login |
|---|---|---|
| `/entrar`, `/cadastrar` | entrada e cadastro | não |
| `/` | início: recomendações, ouvidas recentemente, novidades de quem sigo, minhas playlists | sim |
| `/buscar` | busca de músicas e playlists públicas; o estado fica no endereço (`q`, `aba`, `genero`, `ordem`) | sim |
| `/buscar/playlist/:id` | uma playlist aberta pela busca, com "Voltar à busca" (lugar: mapa da linha) | sim |
| `/musica/:id` | página da música (pública; ações pedem login) | não |
| `/tocando` | tocando agora: a janela na tela inteira, com letra, paradas e playlists em abas (sem música tocando, volta para `/`) | não |
| `/favoritos` | favoritas | sim |
| `/playlists`, `/playlist/:id` | minhas playlists e favoritas / uma playlist | sim |
| `/perfil/:username` | perfil público | sim |
| `/configuracoes` | perfil e instrumento principal | sim |
| `/publicar`, `/musica/:id/editar` | publicar / editar música | sim |
| `/painel` | painel das minhas músicas publicadas: números, gráfico de 30 dias e tabela com o interruptor "Contar no painel" | sim |

### 4.3 Visualizador

O visualizador vale para o app inteiro, não só para o `/tocando`: toda tela tem uma janela com a cidade passando.

- `PlayerContext` cria o `AudioContext` no primeiro gesto de tocar (exigência dos navegadores) e liga o `<audio>` a um `AnalyserNode` (`createMediaElementSource`, `fftSize = 1024`). Depois disso o som passa pelo contexto até o destino.
- `player/ritmo.ts` tem um laço único de `requestAnimationFrame` que lê o espectro em dB (`getFloatFrequencyData`, sem a suavização do analisador, que borrava o começo do bumbo) e passa por três peças puras e testadas de `player/batida.ts`:
  1. **DetectorDeAtaques:** fluxo espectral do grave (43 a 215 Hz) em dB, num passo fixo de no mínimo 12 ms (o resultado não muda com telas de 120/144 Hz). Ataque = fluxo acima da média do último segundo mais 1,8 desvio, com piso e no máximo um a cada 0,2 s.
  2. **Compasso:** autocorrelação do fluxo dos últimos 6 s (períodos de 0,3 a 1 s, preferência leve por ~120 bpm) dá o andamento; um pente sobre as últimas 8 batidas dá a fase. Modelo de dois estados: depois de travar, só considera períodos perto do atual e só troca de andamento quando um período sem parentesco (não dobro, metade nem 3:2) vence com folga por ~1 s; a fase é corrigida aos poucos (15%, no máximo 15 ms por estimativa), e salto de fase só com evidência repetida. Trava com autocorrelação ≥ 0,25 em duas estimativas seguidas; solta abaixo de 0,15.
  3. **Envelope:** a luz de cada batida (subida ~45 ms, queda ~260 ms).
- Com o compasso travado, as batidas são previstas e acendem em `batida + latência da saída de áudio − latência da tela − subida do envelope` (`atrasoVisual`): o pico da luz coincide com o som no ouvido, inclusive com fone Bluetooth. Sem trava, cada ataque detectado acende.
- Medido numa bancada que roda esse código sobre músicas reais decodificadas (o `AnalyserNode` do navegador avançado quadro a quadro): em 4 de 7 faixas do acervo o compasso trava a maior parte do tempo, com as batidas regulares (desvio de 3 a 53 ms entre intervalos, antes 87 a 247 ms); em músicas muito sincopadas ou com bumbo duplo rápido ele fica solto e a luz segue os ataques.
- Música nova, salto na posição e pausa reiniciam o rastreamento (`reiniciarRitmo`).
- Quem assina o laço: a paisagem (`cena/Paisagem.tsx` + `cena/cidade.ts`, desenhada num `<canvas>`), o letreiro de destino (`components/Placa.tsx` + `cena/matriz.ts`, outro `<canvas>`) e os elementos que pulsam (`usePulso`, que escreve `--pulso` no elemento: ponto "você" do corredor, botão de tocar, parada atual da busca).
- Funciona porque o áudio vem da mesma origem (`/api/musicas/{id}/audio`). Com `prefers-reduced-motion`, a paisagem é um quadro parado e nada pulsa; pausado, o ônibus desacelera até parar.

Cada rota é um lugar do ônibus (`cena/lugares.ts`); o `Layout` posiciona a janela conforme o lugar. Detalhes visuais em [DESIGN.md](DESIGN.md).

## 5. Ciclos de entrega

O sistema é construído em ciclos. A ordem está em [flow-index.md](flow-index.md#4-ciclos).

## 6. Decisões e alternativas

| Decisão | Alternativas consideradas | Escolha e motivo |
|---|---|---|
| Fonte do acervo | A) Jamendo + LRCLIB; B) Deezer (prévias de 30 s) + LRCLIB; C) Audius + LRCLIB | **A.** Músicas completas, download legal (Creative Commons) e gêneros para a recomendação: todas as funcionalidades ficam reais. Custo aceito: só artistas independentes, e muitas letras indisponíveis. B teria músicas famosas, mas só 30 s e sem download; C tem acervo mais estreito e menos letras. |
| Mundo visual | roda de samba, capa de LP, lambe-lambe, fita cassete, painel de partidas, ciclorama, padrão de streaming | **Janela do ônibus.** |
| Cifras e partituras | arquivo por instrumento; cifra digitada como texto | **Arquivo (PDF ou imagem) por instrumento.** |
| "Parte que só toca a música" | modo tela cheia; área tipo rádio | **Modo tela cheia "tocando agora" com o visualizador.** |
| Público principal | músicos; ouvintes; artistas independentes | **Ouvintes primeiro.** |
| Músicas externas no banco | consultar o Jamendo a cada uso; importar ao aparecer na busca | **Importar na busca:** toda música tem `id` local e todas as funcionalidades tratam as duas origens igual. |
| Áudio externo | navegador direto no Jamendo; repassar pela API | **Repassar pela API:** mesma origem para o visualizador e chave no servidor. Custo: banda passa pelo backend, irrelevante em uso local. |
| JWT | biblioteca jjwt + filtro próprio; resource server do Spring | **Resource server do Spring Security** com HS256: menos código próprio. |
| Frontend | React + Vite + TS; HTML/JS puro servido pelo Spring | **React + Vite + TS:** player persistente entre telas e visualizador. |
| Banco dos testes | PostgreSQL via Testcontainers; H2 | **H2** em memória: a máquina não tem Docker. |
| Java | 26; 25 | **25 LTS**, o JDK instalado; a especificação aceita outras versões. |
