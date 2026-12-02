# Produto

## Plataforma

web

## Stack

- Backend: Spring Boot 4 (Java 25, Maven Wrapper, Spring Web MVC, Spring Data JPA, Spring Security, Bean Validation, Lombok), PostgreSQL. Segurança com Basic Auth (só no login) e JWT (demais requisições).
- Frontend: React + Vite + TypeScript, porque o modo "tocando agora" usa a Web Audio API para reagir ao som e uma SPA mantém o player tocando entre as telas.
- Catálogo externo: Jamendo API (músicas completas com licença Creative Commons). Letras: LRCLIB.

## Usuários

Ouvintes, em primeiro lugar: pessoas que escutam música, montam playlists e descobrem músicas novas, muitas vezes de fone, no trajeto ou à noite. Uma parte deles toca algum instrumento e usa letra, cifra e partitura para acompanhar. Qualquer usuário também pode publicar suas próprias músicas.

## Propósito

Plataforma de música onde se escuta, organiza e publica músicas, com letra, cifra e partitura junto do áudio. O acervo não depende só do que os usuários publicam: músicas do Jamendo entram no sistema pela busca e convivem com as publicadas.

É um trabalho final de disciplina. Está "pronto" quando tiver frontend funcional, API Spring Boot e conexão com banco de dados, sem complicação desnecessária. Depois disso, cresce com as funcionalidades planejadas.

## Posicionamento

A música vem com o material para tocá-la. Cada música pode ter um arquivo de cifra ou partitura (PDF ou imagem) por instrumento, e a plataforma mostra automaticamente o do instrumento principal do perfil do usuário.

## Contexto de uso

- O usuário entra, busca ou recebe recomendações, toca uma música e segue ouvindo enquanto navega (o player não para ao trocar de tela).
- Quem toca um instrumento abre a cifra ou a partitura na página da música ou no modo "tocando agora".
- Quem publica envia áudio, capa, letra, clipe e arquivos de cifra/partitura, e acompanha os números no painel.
- Links de música são compartilhados fora da plataforma e abrem uma página pública da música.

## Funcionalidades e restrições

- Escutar, favoritar, buscar e baixar músicas. Download só quando permitido: por quem publicou, ou pela licença da faixa do Jamendo.
- Letra em texto: digitada por quem publica ou buscada no LRCLIB. Pode não existir ("letra indisponível").
- Cifras e partituras como arquivos (PDF ou imagem), um por instrumento e tipo. Só músicas publicadas na plataforma têm esses arquivos.
- Perfil com instrumento principal (pode ser "nenhum"). A plataforma escolhe a cifra/partitura pelo instrumento, com o primeiro arquivo enviado como padrão.
- Playlists públicas ou privadas (privada: só o dono vê).
- Publicar música com áudio e, opcionalmente, capa, clipe de vídeo, letra e arquivos de cifra/partitura.
- Seguir outros perfis e ver as novas publicações de quem se segue.
- Recomendação: quando a fila acaba, ela continua com músicas parecidas com as que acabaram de tocar (gênero, artista, clima e instrumentos do som, andamento) e com o que outros ouvintes das mesmas músicas também ouviram, sem repetir o que tocou nos últimos dias. No início, "Para você" pelos gêneros mais ouvidos (planejado).
- Compartilhar: link público da música (menu de compartilhamento nativo quando houver).
- Painel com os números das músicas publicadas pelo usuário.
- O app inteiro acontece dentro de um ônibus à noite: cada tela é um lugar dele, e a cidade passa pela janela em todas. Buscar é levantar e olhar o mapa da linha; ouvir é sentar na janela.
- Modo "tocando agora" em tela cheia, só com a janela. As luzes da cidade e da interface pulsam no ritmo da música.
- Todo usuário pode publicar; não há papel de artista nem de moderador.
- Arquivos enviados ficam em disco local; o banco guarda caminhos e metadados.
- Faixas do Jamendo exigem crédito ao artista e link da licença na página da música.
- Nome do produto: NIGHTRIDE.

## Marca

- Interface em português (pt-BR).
- Nome: NIGHTRIDE (o ônibus da noite), sempre em caixa alta, como no letreiro. No código, o nome aparece como uma constante única (`NOME_APP`), fácil de trocar.
- Mundo visual escolhido: "Janela do ônibus" (ver `DESIGN.md`).

## Princípios

1. Ouvir vem primeiro; as ferramentas de músico ficam a um toque, sem atrapalhar quem só quer escutar.
2. Simples o bastante para entregar como trabalho de disciplina; nada de infraestrutura que o escopo não pede.
3. O instrumento do usuário personaliza o que ele vê, sem pedir nada a mais.
4. Música publicada e música do Jamendo se comportam igual para quem ouve.
5. Ausência é um estado honesto: "letra indisponível" é melhor do que uma letra errada.

## Acessibilidade e inclusão

- WCAG 2.1 AA: contraste, foco visível, navegação por teclado em todo o player.
- `prefers-reduced-motion`: o visual do "tocando agora" vira estático.
- Cor nunca é o único sinal de estado (tocando, pausado, favorito).
