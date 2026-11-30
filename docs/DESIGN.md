# Design

Mundo visual escolhido: **Janela do ônibus**. O app deve ser responsivo e cobrir todos os estados de cada tela.

## Visão geral

Ouvir música como quem volta para casa de ônibus à noite, de fone: a cidade passa pela janela, um letreiro de LED diz para onde se vai, as próximas paradas estão marcadas na linha. O app é escuro porque a cena é noturna e íntima, não por moda.

Desde o ciclo 2 o app inteiro se passa **dentro do ônibus** (o produto passou a se chamar NIGHTRIDE). Cada tela é um lugar dele, da frente para o fundo, e trocar de tela é andar pelo corredor:

| Lugar | Telas | O que se vê |
|---|---|---|
| Ponto | Entrar, Cadastrar | Fora do ônibus: a cidade é o fundo da tela inteira; o formulário fica sob a placa |
| Mapa da linha | Buscar | Em pé na porta: a lista de resultados é a linha com as paradas; à direita, o vidro da porta (duas folhas) |
| Seu banco | Início, página da música | Sentado: janela grande ao lado, com a música tocando escrita no vidro e a capa refletida |
| Janela | Tocando agora | A tela inteira é a janela; música à esquerda, abas Letra, Paradas e Playlists à direita |
| Bagageiro | Favoritas (a mochila), Playlists | Faixa de janelas vista do corredor, com os trilhos do bagageiro na frente |
| Fundão | Publicar, Editar, Painel | O vidro traseiro, largo; o fundão é onde se toca música no ônibus |

O mundo aparece nestes elementos e só neles:

- **A janela e a cidade** (`Janela`, `Paisagem`): presentes em todo lugar, num tamanho que depende do lugar. A cidade se move com o grave da música e pulsa na batida.
- **A placa de LED** com o nome do app, na frente da planta do ônibus (desktop) e sobre o formulário de entrada.
- **O corredor** (`Navegacao`): a planta do ônibus com o ponto âmbar "você".
- **A linha e as paradas**: resultados da busca, filas e playlists.

Dentro de cada lugar, a tarefa (busca, formulários, listas) é interface limpa sobre a paleta noturna. O mundo dá identidade; não atrapalha tarefa.

Princípios herdados da rodada de direção:

- Cada estado tem uma cor fixa: âmbar (`led`) é "tocando"/ativo e nada mais usa âmbar.
- Pausa é um estado visível: o ônibus para, as luzes param de passar.
- Um único brilho marca o item ativo; o resto da tela fica apagado.
- Detalhes recompensam quem olha de perto: a capa refletida no vidro, gotas escorrendo.

## Cores

### Primárias

- **`led` #ffb000**: âmbar de letreiro. Exclusivo de estado ativo: botão de play, música tocando, aba selecionada, progresso, parada atual. Nunca decorativo.

### Secundárias

- **`sodio` #ff9a2e**: luz de poste. Só no visualizador (as luzes que passam na janela).

### Neutras

- **`noite` #0c1222**: fundo do app.
- **`vidro` #152038**: céu da janela.
- **`painel` #11141a** e **`superficie` #151a24**: barra do player, cartões, campos.
- **`borda` #2a3142**: divisões e contornos de campos.
- **`moldura` #2a2f38**: a moldura da janela no "tocando agora".
- **`texto` #dfe6f2**: texto principal (cor de chuva).
- **`texto-sub` #9fb0cc**: texto secundário. Contraste ≥ 7:1 sobre `noite`.
- **`letreiro-fundo` #050505**: fundo da placa de LED.
- **`erro` #ff7a6b**: mensagens de erro, sempre com texto explicando.

### Regras

- **Âmbar é estado.** Se algo âmbar não está ativo, está errado.
- **Só existe tema escuro.** A cena é noturna; não há tema claro.

## Tipografia

- **Doto** (pontos de LED) é a fonte reservada aos letreiros (`--fonte-letreiro`). Hoje nenhum texto a usa: a placa desenha os pontos num `<canvas>` (`cena/matriz.ts`) e o "tocando agora" não tem mais letreiro de texto. Se um letreiro de texto voltar, usa só essa fonte. Nunca em título, parágrafo, botão ou formulário.
- **Hanken Grotesk** para todo o resto.

### Hierarquia

Todo `font-size` do código vem de um token `--tam-*` em `frontend/src/styles/tokens.css`; não há tamanho solto.

- `placa` 20px/900: nome do app na placa de LED.
- `titulo-1` 72px/700: título da música no "tocando agora" (encolhe com a altura da tela, entre `titulo-3` e este tamanho; com mais de 28 caracteres, o teto é `titulo-2`) e na página da música (`titulo-1-compacto`, 36px, no celular).
- `titulo-2` 32px/700: título da página (o `h1` de cada tela).
- `titulo-3` 22px/700: título de seção dentro da tela (classe `tituloSecao` de `Pagina.module.css`), de estado vazio e o título da música no celular, no "tocando agora".
- `corpo` 16px/400: texto geral; 600 em nomes de música e de playlist em lista; 700 em botões.
- `letra` 22px/400, entrelinha 1,6: letra da música. Na letra cantada, a palavra que está sendo cantada fica em 600 (semibold, o único peso extra); uma cópia invisível em 600 reserva a largura de cada palavra, para o peso não empurrar as vizinhas.
- `--tam-letra-janela` (de 20px a 26px, cresce com a largura da tela): letra e versos no "tocando agora", em todas as larguras, celular incluso. Fora dele, a letra usa `letra`.
- `pequeno` 15px/600: metadados, abas, chips, tempo, erros.
- `legenda` 12px/600: rótulos da barra de navegação do celular, onde seis itens dividem a largura.

### Regras

- Tempo, contagens e números do painel usam `font-variant-numeric: tabular-nums`.
- Frases em caixa normal (sentence case). Caixa alta só na placa de LED, como num letreiro de verdade.
- Títulos não terminam em ponto.
- Medida de texto corrido: até 70 caracteres.
- No "tocando agora" não há reticências: título, artista e nomes das paradas e das playlists quebram a linha. Título com mais de 28 caracteres tem teto de tamanho menor, não é cortado.

## Layout

- **Desktop (≥ 1024px):** sem faixa no topo. Corredor à esquerda (236px), da altura da tela e fixo nela (não sticky: com escala de tela fracionária, o sticky faz os ícones tremerem ao rolar): placa de LED na frente, a planta do ônibus com os lugares (rótulo da ação + nome do lugar) e "Sair" (descer) no pé. Barra do player fixa embaixo (96px, com 24px de margem).
- **Tablet (640–1023px):** corredor só com ícones (84px) e sem a placa.
- **Celular (< 640px):** corredor na barra inferior, o ônibus de lado com o ponto "você" na borda de cima; barra do player compacta logo acima.
- **Onde fica a janela (`data-lugar` no Layout):** a partir de 900px, no banco ela fica à esquerda (7fr) e a tela à direita (5fr); no "tocando agora" ela é a tela inteira, fixa atrás do palco, em qualquer largura; no mapa da linha é uma coluna à direita (24%); no banco e no mapa ela acompanha a rolagem (sticky). No bagageiro e no fundão é uma faixa no topo. Abaixo de 900px, toda janela é uma faixa no topo da tela (o banco com 36vh), exceto o "tocando agora", que segue sendo a tela inteira.
- No "tocando agora" não há corredor: o passageiro só olha pela janela; "Voltar" ou `Esc` levanta do banco.
- Todo controle tocável (botão, aba, chip, item de navegação, campo) tem altura mínima `--alt-controle` (44px).
- Margens laterais: 40px desktop, 16px celular. Espaçamentos da escala de `tokens.css`.
- "Tocando agora" (qualquer largura): a janela é a tela inteira. No desktop, capa e título à esquerda, abas Letra/Paradas/Playlists centradas à direita, logo acima do painel (a partir de 720px, o lado das abas tem `padding-top` de `clamp(24px, 9vh, 96px)`), e controles no pé, na largura toda. Esta tela não tem botão de tela cheia. A capa é `min(44vh, max(120px, calc(100vh - 370px)), 30vw, 440px)` a partir de 720px de largura, sem outro ajuste por altura da janela. Abaixo de 720px (`max-width: 719px`), capa de 88px com o título ao lado, abas centradas, o painel da aba ocupando o resto da tela (rola por dentro) e controles no pé.

## Elevação e profundidade

- A profundidade vem da janela: moldura interna (`inset 0 0 0 10px`) e sombra `0 20px 40px rgba(0,0,0,.5)`.
- Cartões não têm sombra; separam-se do fundo pela cor `superficie`.
- Exceções intencionais na letra cantada: o preenchimento âmbar da palavra (`background-clip: text`) é uma barra de progresso dentro do texto, e o halo da palavra cantada é o halo de um LED aceso, que respira com a batida (0,35 da força na estrofe, inteira no refrão).
- Brilho (glow) só em fontes de luz reais do mundo: texto dos letreiros de LED e luzes da cidade (postes, janelas, faróis). Na interface, o que pulsa no ritmo é anel ou moldura âmbar (estado "tocando"), não halo decorativo.

## Movimento

Vocabulário tirado da referência de movimento (motion-reference.takayustudio.jp), com três curvas em `tokens.css`: `--curva-chegada` (easeOutExpo), `--curva-viagem` (easeInOutQuint) e `--curva-saida` (easeInQuart).

| Momento | Movimento | Duração |
|---|---|---|
| Trocar de lugar pelo corredor | View transition: a tela anterior sai com desfoque para o lado oposto (trail exit) e a nova entra como uma cortina (mask wipe) no sentido da caminhada (`data-sentido` = `frente`/`fundo` no `<html>`); a janela muda de tamanho ao vivo | 260 ms saída, 560 ms entrada |
| Chegar numa tela | O `h1` sobe por trás de uma máscara (line mask up) | 620 ms |
| Você anda no corredor | Encaixe magnético do ponto âmbar | 620 ms |
| Música nova | Capa, título e artista entram desfocados e assentam (blur resolve + tracking), o artista 120 ms depois | 820 ms |
| Trocar de aba na janela | O painel novo sobe 10px e clareia; o sublinhado âmbar cresce do centro até a aba ativa | 500 ms |
| Imersão no "tocando agora" | Capa, título e artista, abas, "Voltar", anterior/próxima, barra de posição e o conteúdo do painel ficam a opacidade 0,8 e voltam a 1 com o ponteiro ou o foco no bloco. Fora disso ficam em 1: o botão de tocar, a linha cantada atual e o painel de letra com tempos | 250 ms |
| Lista de playlists | Os itens entram em sequência, subindo 6px (35 ms entre eles) | 400 ms |
| Paradas da janela | As paradas entram em sequência, subindo 6px (35 ms entre elas) | 400 ms |
| Resultados da busca | Traço desenhado (path) e paradas chegando em sequência (stagger) | 700 ms; 35 ms por parada |
| Batida da música | Pulso: anel, moldura e brilho crescem e decaem | subida ~45 ms, queda ~260 ms |
| Letra cantada | O verso atual cresce (1,22; refrão 1,34) e entra desfocado, assentando; a palavra cantada se enche de âmbar e sobe 0,1em, e as cantadas ficam no alto até o verso acabar; os versos passados esmaecem com desfoque leve | 600 ms o verso, 500 ms a palavra |
| Refrão | Zoom de 1,07 na letra, outros versos a 35%, brilho âmbar no fundo (radial, que chega a zero antes da borda), feixe de luz (esmaecido em cima e embaixo) a cada verso novo; as palavras cantadas dão um tranco na batida (escala até 1,09) e a atual ganha halo | 900 ms o zoom e o feixe; tranco ~80 ms |
| Letreiro de destino | Reescrita coluna a coluna, com a cabeça de varredura acesa fraca | 700 ms |

`prefers-reduced-motion`: sem view transition, sem deslocamentos nem letras em sequência (só esmaecimento), cidade parada e nada pulsa. Na letra cantada: sem transform, animação, desfoque, zoom, feixe, fundo nem halo; ficam só a cor e o peso (a palavra acende inteira quando começa). Na imersão do "tocando agora", a mudança de opacidade é imediata.

## Formas

- Janela: cantos de 28px (`lg`), como a janela de um ônibus.
- Cartões e barra do player: 18px (`md`).
- Campos e botões retangulares: 8px (`sm`).
- Play, abas e chips: pílula.

## Componentes

### Placa de LED

O letreiro de destino na frente do ônibus, com o nome do app. É uma matriz de LEDs de verdade, desenhada num `<canvas>` (`cena/matriz.ts`): fonte de pontos 5×7, LEDs acesos âmbar com centro mais claro e halo, e os **apagados à vista** em âmbar escuro (`#21180a`), como num letreiro real. Caixa preta (`letreiro-fundo`) com moldura de 2px `moldura`, cantos `sm`, fundo rebaixado e um vidro com reflexo fraco na metade de cima. Componente `Placa`.

- **Onde:** na frente da planta do ônibus, dentro da carroceria (desktop); no alto da tela, compacta (22px de matriz), no celular e no tablet, onde o corredor não tem espaço; sobre o formulário de Entrar/Cadastrar, na largura dele (o letreiro grande da tela).
- **Movimento:** ao aparecer, e a cada música nova, o letreiro se reescreve coluna a coluna da esquerda para a direita em 0,7 s, com a coluna sendo escrita acesa fraca (a cabeça de varredura de um painel). O halo cresce com o pulso da música. Com movimento reduzido, aceso e parado.
- **Acessível:** o texto do nome fica no HTML (escondido da vista); o canvas é decorativo.
- Não é link nem leva estado: o âmbar aqui é a luz do letreiro, a única exceção a "âmbar é estado". O texto vira maiúsculas sem acento, como num letreiro de ônibus.

### Barra do player

Os controles (`components/ControlesPlayer`: anterior, tocar/pausar com o anel que pisca na batida, próxima e a posição) aparecem num lugar só por tela, sem repetir o que a tela já mostra:

- **Faixa do player** (`BarraPlayer`), em todas as telas menos o tocando agora: fina (64px), fixa embaixo, ao lado do corredor. O trecho já percorrido é a linha âmbar na borda de cima (traço de 3px; o botão da posição aparece ao passar o mouse ou focar; área de toque de 44px). Embaixo dela: anterior (some na faixa estreita), tocar/pausar, próxima, título e artista (rolam como letreiro quando não cabem), o tempo "1:24 / 3:41" (faixa larga) e "Olhar pela janela". Sem capa nem favoritar: a janela e as páginas já mostram.
- **Tocando agora:** sem faixa. Os controles ficam no pé da tela, na largura toda: no desktop, botões e barra de posição lado a lado; no celular, a barra de posição em cima e os botões centrados embaixo.
- Teclado: espaço toca/pausa em qualquer tela quando o foco não está num campo; setas na linha de posição andam 5 s.

### Linha e paradas

Lista vertical com um traço âmbar à esquerda e um círculo por música. A parada atual é preenchida de âmbar; as outras, só contorno. Usada nas playlists (`LinhaParadas`). A fila do "tocando agora" usa `ParadasJanela`, descrita abaixo.

### Paradas da janela

A aba Paradas do "tocando agora" (`ParadasJanela`) mostra a parada anterior (se houver), a atual e até quatro seguintes, com o traço âmbar à esquerda. Cada parada é um botão da linha inteira (altura mínima de 56px), com capa de 40px (ou as iniciais), título, artista e duração, que some no celular. A atual tem ponto âmbar cheio, título âmbar e "· tocando" ou "· pausada" depois do artista, com `aria-current`. Clicar na atual toca ou pausa; nas outras, pula para a música. Título e artista quebram a linha, sem reticências.

### Janela (assinatura)

Moldura de borracha de 10px, cantos `lg`, sombra `0 20px 40px`. Dentro, o `<canvas>` da cidade (`cena/cidade.ts`), sempre relativo à altura da janela: céu `vidro`, brilho de sódio no horizonte, prédios distantes e próximos em paralaxe com janelas acesas (quentes `sodio` e frias `texto`), rua, postes com halo `sodio`, faróis na contramão e gotas paradas no vidro. Sentado (banco), o vidro mostra a capa refletida (`mix-blend-mode: screen`) e o título e o artista no pé, sobre uma faixa escura que garante o contraste. Sem música: "Nada tocando. O ônibus espera no ponto." No banco, "Olhar pela janela" abre o "tocando agora", em que a janela é a tela inteira, atrás do palco, com um véu escuro mais forte à direita e no pé para ler as abas e os controles, e pede tela cheia ao navegador; no celular, sem cantos arredondados.

A janela é um elemento só, no mesmo lugar da árvore: trocar de tela não reinicia a viagem, e a transição de tela muda o tamanho dela ao vivo.

### Ritmo (luzes que pulsam)

O grave da música acelera o ônibus e faz o horizonte e os postes respirarem (o nível suavizado); a batida acende algumas janelas dos prédios, aumenta o halo dos postes e solta faróis. Na interface, o mesmo pulso (`--pulso`) engrossa o brilho dos letreiros, faz o anel do botão de tocar piscar, o ponto "você" do corredor respirar e a parada atual da busca marcar o compasso. Pausado, o ônibus desacelera e para; `prefers-reduced-motion`: cidade parada e nada pulsa.

Como a batida é achada (`player/batida.ts`, detalhes em ARCHITECTURE §4.3):

- **Suave:** cada batida acende em ~3 quadros (nunca salta de apagado a aceso num quadro) e apaga como lâmpada (~0,26 s). Batida forte acende mais que fraca.
- **Na hora:** com andamento claro, o compasso trava numa grade de batidas e as prevê; elas acendem de forma regular, mesmo quando um bumbo não é detectado, e o disparo compensa a latência da saída de som (com fone Bluetooth, a luz espera o som chegar). Sem andamento claro (música sincopada, bateria muito rápida), cada ataque forte do grave acende.

### Corredor (navegação)

A planta do ônibus vista de cima: contorno `borda` com cantos de ônibus e para-brisa (borda de 6px) na frente, corredor tracejado, os lugares da frente para o fundo (Buscar, Início, Favoritas, Playlists, Publicar, Painel) e "Sair" fora da carroceria. O ponto âmbar é "você" e anda até o lugar da tela atual (encaixe de 620 ms, `easeInOutCubic`); na página da música ele fica no banco. O nome do lugar ("Mapa da linha", "Seu banco", "Mochila", "Bagageiro", "Fundão") é decoração (`aria-hidden`): o link se chama pela ação. O item Painel tem o subtítulo "Última fila", também decorativo.

### Paradas da busca

Os resultados da busca são as paradas do mapa da linha: o traço (`borda`) é desenhado de cima para baixo e as paradas chegam em sequência (35 ms entre elas, só as 12 primeiras). A capa quadrada é a placa da parada; a música tocando tem a moldura âmbar que pulsa, título âmbar e equalizador.

### Botões

Primário claro (`botao-primario`), secundário com contorno `borda`, perigo com contorno ou fundo `erro`. Definidos uma vez em `components/Controles.module.css` (`primario`, `secundario`, `perigo`, `perigoCheio`, `link`, `alerta`); as telas herdam com `composes` e só acrescentam posição. Todos com 44px de altura mínima, recuo lateral de 20px, borda de 1px e texto `corpo`/700, para primário e secundário alinharem lado a lado. Rótulos dizem a ação ("Publicar música", "Salvar alterações", "Criar playlist"). Foco visível: contorno de 3px `led` com 3px de afastamento.

### Abas

Letra / Cifra / Partitura na página da música. Aba ativa em âmbar. A aba Cifra/Partitura mostra o instrumento ("Cifra de violão, seu instrumento principal") e um seletor para trocar.

No "tocando agora", as abas são Letra, Paradas e Playlists (`AbasJanela`), centradas sobre o painel à direita da janela, logo acima dele a partir de 720px. A ativa fica em âmbar, com sublinhado que cresce do centro. Em repouso ficam a opacidade 0,8 e voltam a 1 com o ponteiro ou o foco (ver Motion). Setas trocam de aba e focam a nova; Home e End vão para a primeira e a última; só a aba ativa entra no Tab. A aba escolhida continua ao trocar de música.

### Cartões de música

Capa quadrada, título, artista, gênero. Ao passar o mouse ou focar, aparece o botão de tocar. Música tocando: título em âmbar e um indicador de "tocando" que não depende só da cor (ícone de equalizador).

### Painel do artista

- Quatro números no topo, com o rótulo ao lado, em números tabulares. Celular: grade 2×2. A nota "Minutos contados desde 25/11/2026" fica embaixo deles.
- Gráfico de linha das reproduções dos últimos 30 dias: cor de texto, sem âmbar (âmbar é só estado ativo). Quem lê tela tem a descrição com total e pico, e uma tabela oculta.
- Tabela por música, ordenável pelos cabeçalhos (botões com `aria-sort`). Cada linha tem o interruptor "Contar no painel" (checkbox), otimista e com reversão em erro. Músicas fora do painel continuam na tabela, com o interruptor desligado. A última coluna ("Ações", cabeçalho só para leitor de tela) tem o link secundário "Editar" (ícone lápis, nome acessível "Editar {título}"), que leva a `/musica/:id/editar`, e o botão de perigo "Apagar" (ícone lixeira, nome acessível "Apagar {título}"), que confirma numa janela nativa e mantém a tela no Painel. No topo, ao lado do título, o botão primário "Publicar música" quando há músicas. Celular: a tabela vira lista, uma música por bloco, com Editar e Apagar juntos numa linha própria, à esquerda.

### Campos

Fundo `painel`, borda `borda`, rótulo sempre visível acima. Erro: borda e texto `erro` com a mensagem embaixo. Exceção: o campo da busca não tem rótulo visível, porque o título grande da tela já diz o que é; o nome acessível fica em `aria-label`.

### Estados vazios e de erro

Vazio (`EstadoVazio`) é uma linha ainda sem paradas: à esquerda, o traço da "Linha e paradas" tracejado em `borda`, terminando num círculo só de contorno `texto-sub`; à direita, título opcional (`titulo-3`), a frase e a ação que resolve o vazio. Sem cartão de fundo e sem âmbar, porque nada ali está tocando. Dentro de uma seção que já tem título, o vazio vai sem título.

Cada vazio diz o que aconteceu e oferece a saída concreta: "Nada encontrado para “zzz”" com "Limpar busca" e "Tirar filtro de Rock"; "Nenhuma favorita ainda" com "Buscar músicas"; "Você ainda não favoritou playlists." com "Buscar playlists"; catálogo sem músicas com "Publicar música". Outros textos: "Letra indisponível para esta música." / "O Jamendo não respondeu. Mostrando só as músicas publicadas aqui."

Carregando, o esqueleto tem a forma exata do que vai chegar, pulsando por 4,8 s e depois parado (com movimento reduzido, parado desde o início):

- Busca, aba Músicas: as paradas do mapa da linha (`EsqueletoParadas`): o traço já desenhado, a placa quadrada de cada parada, título e artista, o lugar do botão de tocar. O leitor de tela ouve "Buscando músicas…".
- Busca, aba Playlists: as linhas de playlist (`EsqueletoPlaylists`), nome e "de @dono"; "Buscando playlists…".
- Início: cartões-esqueleto (`EsqueletoMusicas`) com a forma do cartão de música.
- Outras listas seguem com o texto "Carregando…".

### Letra no Publicar

A seção Letra do Publicar/Editar é a única com campos na largura toda da página (`.secaoLarga`, sem o limite de 560px, ao lado da coluna de 220px do título): o modo do modelo precisa de duas colunas (a letra e o tempo de cada palavra). No celular volta a uma coluna.

- **Escolha do modo:** dois botões grandes lado a lado ("Reconhecer com o modelo" e "Marcar à mão"), cada um com título e uma linha de explicação, `aria-pressed`; o escolhido ganha contorno âmbar de 1px mais um anel interno de 1px, sem preenchimento. Empilham no celular. Sem o modelo no servidor, sobra só "Marcar à mão" e a linha "O reconhecimento da letra não está ativo neste servidor."
- **Edição sem áudio novo:** a análise não começa sozinha; o modo do modelo mostra a linha "O modelo ouve a música já publicada e encontra o tempo de cada palavra." e o botão secundário "Analisar o áudio guardado". Escolher um arquivo novo inicia a análise dele na hora.
- **Painel do modelo:** superfície `superficie` com borda e raio médio. Lista ordenada de etapas (enviando, ouvindo, alinhando) com uma marca por etapa: a atual em âmbar respirando, as feitas em cinza, a com erro em `erro`; barra de progresso de 4px em âmbar. Abaixo, "O que o modelo está ouvindo" e, depois, a letra ao lado do tempo de cada palavra: palavra casada com fundo âmbar fraco e tempo âmbar; palavra estimada com contorno tracejado. O resumo ("28 de 31 palavras casaram...") fica numa região `aria-live="polite"`, com o botão "Ajustar à mão".
- **Grade à mão:** player de 44px, botão grande "Marcar "palavra" agora" com a tecla Espaço, contagem "N de M palavras marcadas" e uma grade com uma caixa de segundos por palavra: a próxima com contorno âmbar, as marcadas com a caixa em âmbar. Pulso âmbar curto no botão a cada marca.
- **Avisos de envio:** "A letra vai sem tempo: a análise não terminou." (contorno tracejado, `role="status"`) no modo do modelo sem tempos; no modo à mão, "Marque o tempo de todas as palavras (faltam N)." sob a seção, em `erro`, e o foco vai a ela.

Movimento das palavras ouvidas: cada palavra entra subindo 6px e desfocada, assentando nítida (`--curva-chegada`, 450 ms); só a mais nova fica em âmbar, e a faixa esmaece em cima conforme as velhas saem. A faixa é `aria-hidden`: o leitor de tela recebe só o resumo ao terminar. Os bloquinhos de tempo que mudam a cada tecla acendem rápido e voltam. Com `prefers-reduced-motion`, as palavras aparecem sem subir nem desfocar, nada respira e o pulso do botão vira só mudança de cor.

### Compartilhamento e créditos

Página da música do Jamendo mostra "Música de {artista} no Jamendo, licença {licencaNome}" (ex.: "CC BY-NC-SA 3.0") com link para a licença.

## Telas

| Tela | Conteúdo principal |
|---|---|
| Entrar / Cadastrar | Formulário central com a placa de LED logo acima, na largura dele |
| Início | Recomendações para você, Ouvidas recentemente, Novidades de quem você segue, Suas playlists |
| Busca | Campo grande, filtro por gênero, "Ordenar por" (Mais tocadas, Relevância, Nome, Mais recentes), abas Músicas / Playlists; na aba Músicas, uma linha com as paradas (publicadas e Jamendo intercaladas), sem títulos de seção nem marca de origem |
| Música | Capa, título, artista, publicador, ações (tocar, favoritar, adicionar à playlist, compartilhar, baixar), abas Letra/Cifra/Partitura, clipe quando houver, créditos |
| Tocando agora | A tela inteira é a janela: capa, título e controles à esquerda e no pé; à direita, as abas Letra, Paradas (a anterior, a atual e as 4 seguintes; tocar numa pula para ela) e Playlists (tocar uma playlist do começo). "Voltar" (só a seta) no topo. Sem botão de tela cheia: "Olhar pela janela" pede a tela cheia e o `Esc` do navegador sai dela. Cifra e partitura entram quando existirem (ciclo 3) |
| Playlist | Nome, dono, pública/privada, linha com as músicas como paradas, reordenar arrastando ou por teclado; coração "Favoritar playlist" para playlists públicas de outras pessoas. Botão de voltar no topo, em todos os estados: "Voltar às playlists", "Voltar ao início" ou, aberta pela busca (`/buscar/playlist/:id`), "Voltar à busca" (a navegação marca Buscar) |
| Playlists | "Criar playlist" no canto do título (abre a janela "Nova playlist", com o campo de nome; `?nova=1` já a abre), as suas playlists logo abaixo e a seção "Favoritas"; cada lista com carregando, vazio e erro |
| Favoritas | Lista de músicas |
| Perfil | Foto, nome, instrumento, seguir, músicas publicadas, playlists públicas |
| Configurações | Nome, bio, foto, instrumento principal |
| Publicar / Editar | Formulário em etapas visíveis numa só página: áudio, dados, letra, capa e clipe, cifras e partituras por instrumento, permitir download |
| Painel | Quatro números (reproduções, minutos ouvidos, favoritos, em playlists), gráfico dos últimos 30 dias e tabela por música com o interruptor "Contar no painel" e as ações "Editar" e "Apagar"; "Publicar música" no topo ([detalhes](#painel-do-artista)) |

## Faça e não faça

### Faça

- Usar âmbar só para o que está ativo ou tocando.
- Manter formulários, busca e painel limpos, só com a paleta noturna.
- Respeitar `prefers-reduced-motion` na janela e nos cartões-esqueleto.
- Mostrar sempre a origem e o crédito das músicas do Jamendo.
- Deixar a música tocando ao trocar de tela.

### Não faça

- Não usar fonte de LED fora da placa de LED.
- Não pôr a cidade atrás do conteúdo: ela só aparece dentro de uma janela (ou no ponto, onde não há ônibus).
- Não repetir o título da página em outro lugar da tela.
- Não pôr brilho, gradiente decorativo ou vidro desfocado em cartões e botões.
- Não fazer cartões iguais com ícone + título + texto como estrutura de página.
- Não usar rótulo em caixa alta acima de títulos.
- Não usar emoji como ícone; ícones são Lucide, traço único.
