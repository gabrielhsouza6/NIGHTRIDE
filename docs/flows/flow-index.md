# Fluxo geral do sistema

Como o usuário percorre a plataforma e quais fluxos sustentam cada parte. Cada funcionalidade tem seu próprio arquivo `flow-<escopo>.md`, com passos, endpoints, regras e estados.

## 1. Jornada principal

```mermaid
flowchart TD
    V["Visitante"] -->|"link compartilhado"| PM["Página pública da música<br/>(ouvir, ver letra)"]
    V --> E["Entrar / Cadastrar"]
    PM -->|"ação que pede login"| E
    E --> I["Início<br/>recomendações · ouvidas · novidades · playlists"]
    I --> B["Busca<br/>acervo local + Jamendo"]
    I --> M["Página da música"]
    B --> M
    M -->|"tocar"| P["Player<br/>(continua tocando entre telas)"]
    P --> T["Tocando agora<br/>tela cheia + visualizador"]
    M --> F["Favoritar"]
    M --> PL["Adicionar à playlist"]
    M --> LC["Letra · cifra · partitura<br/>(pelo instrumento do perfil)"]
    M --> C["Compartilhar"]
    M --> D["Baixar"]
    I --> PF["Perfis<br/>seguir"]
    I --> PU["Publicar música"]
    PU --> M
    I --> PN["Painel das minhas músicas"]
```

## 2. De onde vêm as músicas

```mermaid
flowchart LR
    subgraph Origem
        J["Jamendo<br/>(busca e recomendação)"]
        U["Usuário publica<br/>(upload)"]
    end
    J -->|"importa ao aparecer na busca"| M[("musicas")]
    U --> M
    M --> Fav["favoritos"]
    M --> Pl["playlists"]
    M --> R["reproducoes"]
    R --> Rec["recomendação por gênero"]
    R --> Pn["painel"]
    M -->|"letra vazia"| L["LRCLIB"]
```

Toda música, publicada ou do Jamendo, vira uma linha em `musicas` com um `id` próprio. A partir daí, favoritos, playlists, reproduções, recomendação e compartilhamento funcionam igual para as duas origens. Só músicas publicadas têm cifra, partitura e clipe; só elas aparecem no painel.

## 3. Índice dos fluxos

| Fluxo | Funcionalidades | Ciclo |
|---|---|---|
| [flow-auth.md](flow-auth.md) | cadastro, login (Basic → JWT), sessão | 1 |
| [flow-search.md](flow-search.md) | buscar música (local + Jamendo), buscar playlists públicas | 1 |
| [flow-player.md](flow-player.md) | escutar música, fila, histórico | 1 |
| [flow-favorites.md](flow-favorites.md) | favoritar música | 1 |
| [flow-playlists.md](flow-playlists.md) | criar playlist, publicar playlist (pública/privada) | 1 (favoritar playlist: 3) |
| [flow-publish.md](flow-publish.md) | publicar música (áudio, capa, letra; clipe no ciclo 3) | 1 |
| [flow-profile.md](flow-profile.md) | perfil, instrumento principal | 2 |
| [flow-lyrics-sheets.md](flow-lyrics-sheets.md) | ler a letra, mostrar cifra, mostrar partitura, adaptar ao instrumento | 2 |
| [flow-follow.md](flow-follow.md) | seguir perfis, novidades de quem sigo | 2 |
| [flow-recommendations.md](flow-recommendations.md) | sistema de recomendação | 2 |
| [flow-now-playing.md](flow-now-playing.md) | parte que só toca a música, interface reage ao som | 3 |
| [flow-share.md](flow-share.md) | compartilhar músicas para outras plataformas | 3 |
| [flow-download.md](flow-download.md) | fazer download de músicas | 3 |
| [flow-dashboard.md](flow-dashboard.md) | dashboard das músicas publicadas | 3 |

O upload de clipe de vídeo e imagem (capa) está em [flow-publish.md](flow-publish.md): a capa entra no ciclo 1, o clipe no ciclo 3.

## 4. Ciclos

```mermaid
flowchart LR
    C1["Ciclo 1 — base que toca música<br/>auth · busca + Jamendo · player · favoritas · playlists · publicar (áudio, capa, letra)"]
    C2["Ciclo 2 — músico e social<br/>perfil + instrumento · letra LRCLIB · cifras e partituras · seguir · recomendação"]
    C3["Ciclo 3 — vitrine<br/>compartilhar · download · clipe · painel<br/>(tocando agora + visualizador já entregues no ciclo 2)"]
    C1 --> C2 --> C3
```

Ao fim do ciclo 1 o trabalho já cumpre o mínimo da disciplina: frontend funcional, API Spring Boot e banco conectado, com músicas reais tocando.

## 5. Regras que atravessam todos os fluxos

- Toda rota da API exige JWT, exceto as públicas listadas em [ARCHITECTURE.md §3.2](ARCHITECTURE.md#32-segurança).
- Erros seguem o formato único de [SYSTEM.md §2.3](SYSTEM.md#23-erros).
- O player é global: nenhuma navegação interrompe a música.
- Toda tela trata carregando, vazio, erro e sucesso.
- Âmbar só marca o que está ativo ou tocando ([DESIGN.md](DESIGN.md)).
