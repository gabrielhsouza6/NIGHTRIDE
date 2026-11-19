# Regras e padrões do sistema

Regras que valem para todo o código e todo o processo. A estrutura está em [ARCHITECTURE.md](ARCHITECTURE.md); o visual, em [DESIGN.md](DESIGN.md).

## 1. Idioma e nomes

- Interface, mensagens de erro da API, documentação e commits em **português (pt-BR)**.
- Código: nomes de domínio em português, como no projeto de exemplo (`Usuario`, `Musica`, `PlaylistService`, `buscarPorId`). Termos técnicos consagrados ficam em inglês (`Controller`, `Repository`, `token`, `request`).
- Java: classes em `PascalCase`, métodos e campos em `camelCase`, constantes em `UPPER_SNAKE_CASE`, enums em `UPPER_SNAKE_CASE`.
- Tabelas no plural e `snake_case` (`playlist_itens`); colunas em `snake_case`.
- Rotas REST no plural e em português (`/api/musicas`, `/api/playlists`).
- TypeScript: componentes em `PascalCase`, funções e variáveis em `camelCase`, um componente por arquivo.
- O nome do produto existe em um único lugar por projeto: `NOME_APP` no frontend (`src/config.ts`) e `spring.application.name` no backend.

## 2. Backend

### 2.1 Camadas

- Controller → Service → Repository. Controller nunca chama repository; service nunca usa tipos HTTP.
- Entidades nunca saem pela API: a entrada e a saída são `record`s em `dto/`.
- Injeção de dependência por construtor (`@RequiredArgsConstructor` do Lombok ou construtor explícito). Sem `@Autowired` em campo.
- Lombok nas entidades: `@Getter`, `@Setter`, `@NoArgsConstructor`. Evitar `@Data` em entidades com relacionamentos (gera `equals`/`hashCode`/`toString` que percorrem as relações e causam laços e consultas desnecessárias).
- Relações `@ManyToOne` e `@ManyToMany` com `fetch = LAZY`. Consultas de listas usam `JOIN FETCH` ou projeções para evitar N+1.
- `@Transactional` nos métodos de service que gravam; `@Transactional(readOnly = true)` nos de leitura que tocam relações lazy.
- Clientes externos (`integracao/`) só são chamados por services.
- Todo acesso a disco passa pelo `ArmazenamentoService`.

### 2.2 Validação

- Bean Validation nos DTOs de entrada (`@NotBlank`, `@Size`, `@Email`, `@Pattern`), com mensagens em pt-BR.
- Regras que dependem do banco (username já existe, música é do usuário) ficam no service.
- Upload: tipo e tamanho conferidos no `ArmazenamentoService` conforme a tabela de [ARCHITECTURE.md §3.4](ARCHITECTURE.md#34-armazenamento-de-arquivos).

### 2.3 Erros

Formato único, gerado pelo `ErroHandler`:

```json
{
  "status": 400,
  "erro": "Requisição inválida",
  "mensagem": "Confira os campos destacados.",
  "campos": { "username": "Use de 3 a 30 caracteres: letras minúsculas, números, _ ou ." }
}
```

| Situação | Exceção | Status |
|---|---|---|
| DTO inválido | `MethodArgumentNotValidException` | 400 |
| Arquivo de tipo ou tamanho inválido | `ArquivoInvalidoException` | 400 (413 quando passa do limite do multipart) |
| Sem token ou token inválido/expirado | (Spring Security) | 401 |
| Usuário não é o dono / ação não permitida (ex.: baixar música sem permissão) | `ProibidoException` | 403 |
| Recurso não existe (ou playlist privada de outro usuário) | `NaoEncontradoException` | 404 |
| Username ou e-mail em uso; material duplicado para o mesmo instrumento | `ConflitoException` | 409 |
| Jamendo ou LRCLIB fora do ar em operação que depende deles (áudio, download) | `ServicoExternoException` | 502 |
| Qualquer outra | `Exception` | 500, mensagem genérica, detalhe só no log |

- Mensagens dizem o problema e como resolver; nunca expõem stack trace, SQL ou caminho de arquivo.
- Playlist privada de outra pessoa responde 404 (não revela que existe).
- Falha do Jamendo na **busca** e na **recomendação** não é erro: responde com o acervo local e `externoIndisponivel: true`. Falha do LRCLIB na **letra** devolve "sem letra" e não marca `letraBuscada`, para tentar de novo depois.

### 2.4 Segurança

- Senhas com BCrypt. Nunca registrar senha, token ou `JWT_SECRET` em log.
- Segredos (`DB_PASSWORD`, `JWT_SECRET`, `JAMENDO_CLIENT_ID`) só por variável de ambiente; nunca no repositório. `JWT_SECRET` com pelo menos 32 caracteres; a API não sobe sem ele.
- Login com erro responde sempre "Usuário ou senha incorretos." (não revela qual dos dois).
- Toda ação sobre recurso de outro usuário é conferida no service (dono da música, dono da playlist).
- Arquivos: nome no disco gerado (UUID), nunca o nome enviado; servidos com o `Content-Type` gravado e `nosniff`.
- Nenhum dado pessoal do usuário vai para Jamendo ou LRCLIB; as consultas levam só título, artista e duração.

### 2.5 Testes

- Desenvolvimento orientado a testes (TDD) nas regras de service: escrever o teste, ver falhar, implementar.
- **Services:** testes de unidade com JUnit 5 e Mockito (repositories e clientes externos simulados).
- **Controllers:** `@WebMvcTest` com MockMvc, conferindo status, JSON e segurança (rota pública vs. protegida).
- **Repositories:** `@DataJpaTest` com H2, só para consultas próprias (`@Query`, query methods não triviais).
- **Integrações:** `JamendoClient` e `LrclibClient` testados contra respostas JSON gravadas em `src/test/resources`, sem rede.
- Nenhum teste chama a internet.
- `./mvnw test` precisa passar antes de cada sugestão de commit.

## 3. Frontend

- TypeScript em modo `strict`. Sem `any` exceto na borda de bibliotecas.
- Chamadas HTTP só em `src/api/`; telas chamam funções como `buscarMusicas(q)`, nunca `fetch` direto.
- Tipos de resposta em `src/api/tipos.ts`, espelhando os DTOs.
- Estado global só em `AuthContext`, `PlayerContext` e `FavoritosContext` (escolhas de favorito compartilhadas entre cartões, player e página da música). O resto é estado local da tela.
- Estilos: CSS Modules por componente + `src/styles/tokens.css` com as variáveis de [DESIGN.md](DESIGN.md). Nenhuma cor ou fonte fora dos tokens.
- Toda tela trata carregando, vazio, erro e sucesso.
- Acessibilidade: elementos interativos são `button`/`a` de verdade, rótulos em todos os campos, `aria-label` em botões só de ícone, foco visível, `prefers-reduced-motion` respeitado.
- Textos de interface: frases curtas em caixa normal, verbos que dizem a ação, sem jargão técnico.
- Testes com Vitest + Testing Library para lógica do player (fila, registro de reprodução aos 30 s) e componentes com regra (seleção de cifra por instrumento). `npm test` e `npm run build` precisam passar.
- A interface segue o [DESIGN.md](DESIGN.md).

## 4. Git

- Commits em conventional commits, mensagem em pt-BR:

  ```
  git add backend/src/main/java/com/projeto/musica/service/PlaylistService.java ...
  git commit -m "feat(playlists): adiciona criação e ordenação de playlists" -m "O que foi feito e por quê."
  ```

- Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `style`.
- `.gitignore` inclui: `backend/target/`, `backend/storage/`, `frontend/node_modules/`, `frontend/dist/`, `.idea/` e `.env*` (exceto `.env.example`).
