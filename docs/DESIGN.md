# Design

Mundo visual escolhido: **Janela do ônibus**. O app deve ser responsivo e cobrir todos os estados de cada tela.

## Visão geral

Ouvir música como quem volta para casa de ônibus à noite, de fone: a cidade passa pela janela, um letreiro de LED diz para onde se vai, as próximas paradas estão marcadas na linha. O app é escuro porque a cena é noturna e íntima, não por moda.

O mundo aparece em três lugares e só neles:

- **A placa de LED** com o nome do app, no alto do trilho de navegação e sobre o formulário de entrada, como o número da linha na frente do ônibus. (Até o ciclo 1 havia um letreiro em faixa no topo de cada tela; saiu porque repetia o título da página e brigava com o trilho.)
- **A janela** é o "tocando agora": cidade, chuva no vidro, luzes de poste passando no ritmo do som.
- **A linha e as paradas** desenham filas e playlists: um traço âmbar vertical com as músicas como paradas.

Todo o resto (busca, formulários, painel, perfil) é interface limpa sobre a paleta noturna. O mundo dá identidade; não atrapalha tarefa.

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

- **Doto** (pontos de LED) só na placa de LED. Nunca em título, parágrafo, botão ou formulário.
- **Hanken Grotesk** para todo o resto.

### Hierarquia

Todo `font-size` do código vem de um token `--tam-*` em `frontend/src/styles/tokens.css`; não há tamanho solto.

- `placa` 20px/900: nome do app na placa de LED.
- `titulo-1` 72px/700: título da música no "tocando agora" e na página da música (`titulo-1-compacto`, 36px, no celular).
- `titulo-2` 32px/700: título da página (o `h1` de cada tela).
- `titulo-3` 22px/700: título de seção dentro da tela (classe `tituloSecao` de `Pagina.module.css`) e de estado vazio.
- `corpo` 16px/400: texto geral; 600 em nomes de música e de playlist em lista; 700 em botões.
- `letra` 22px/400, entrelinha 1,6: letra da música.
- `pequeno` 15px/600: metadados, abas, chips, tempo, erros.
- `legenda` 12px/600: rótulos da barra de navegação do celular, onde seis itens dividem a largura.

### Regras

- Tempo, contagens e números do painel usam `font-variant-numeric: tabular-nums`.
- Frases em caixa normal (sentence case). Caixa alta só na placa de LED, como num letreiro de verdade.
- Títulos não terminam em ponto.
- Medida de texto corrido: até 70 caracteres.

## Layout

- **Desktop (≥ 1024px):** sem faixa no topo. Trilho de navegação à esquerda, da altura da tela: placa de LED no alto, os itens (ícone + rótulo) e "Sair" no pé. Conteúdo ao centro, começando pelo `h1`. Barra do player fixa embaixo (96px, com 28px de margem das bordas).
- **Tablet (640–1023px):** trilho só com ícones e sem a placa (não cabe em 76px).
- **Celular (< 640px):** sem placa e sem faixa no topo; a tela começa pelo `h1`. Navegação em barra inferior, barra do player compacta logo acima dela (capa, título, play); tocar na barra abre o "tocando agora".
- Todo controle tocável (botão, aba, chip, item de navegação, campo) tem altura mínima `--alt-controle` (44px).
- Margens laterais: 40px desktop, 16px celular. Espaçamentos da escala de `tokens.css`.
- "Tocando agora" desktop: janela à esquerda ocupando o espaço livre, coluna de 428px à direita com letra/cifra/partitura e as próximas paradas. No celular, janela em cima e as abas embaixo, rolando.

## Elevação e profundidade

- A profundidade vem da janela: moldura interna (`inset 0 0 0 10px`) e sombra `0 20px 40px rgba(0,0,0,.5)`.
- Cartões não têm sombra; separam-se do fundo pela cor `superficie`.
- Brilho (glow) só em fontes de luz reais do mundo: texto da placa de LED e luzes de poste. Nada mais brilha.

## Formas

- Janela: cantos de 28px (`lg`), como a janela de um ônibus.
- Cartões e barra do player: 18px (`md`).
- Campos e botões retangulares: 8px (`sm`).
- Play, abas e chips: pílula.

## Componentes

### Placa de LED

Plaqueta preta (`letreiro-fundo`) com moldura de 2px `moldura`, cantos `sm`, e o nome do app em Doto âmbar com brilho leve. Componente `Placa`. Aparece no alto do trilho (desktop) e sobre o formulário de Entrar/Cadastrar, na largura dele. Não é link nem leva estado: o âmbar aqui é a luz do letreiro, a única exceção a "âmbar é estado". Nome longo corta com reticências e fica inteiro no `title`.

### Barra do player

Painel inferior fixo: anterior, play/pausa (`botao-play`), próxima, tempo atual, barra de progresso (traço âmbar sobre `borda`), duração, favoritar, abrir "tocando agora". Capa pequena e título à esquerda. Teclado: espaço toca/pausa quando o foco não está num campo; setas avançam 5 s na barra de progresso.

### Linha e paradas

Lista vertical com um traço âmbar à esquerda e um círculo por música. A parada atual é preenchida de âmbar; as outras, só contorno. Usada na fila do "tocando agora" e nas playlists.

### Janela (assinatura)

O "tocando agora": céu `vidro`, silhueta de prédios, gotas no vidro, a capa refletida no canto, título grande embaixo. O `<canvas>` desenha as luzes de poste (`sodio`) passando; a energia do áudio controla velocidade, quantidade e brilho. Pausado: luzes param onde estão. `prefers-reduced-motion`: luzes paradas sempre.

### Botões

Primário claro (`botao-primario`), secundário com contorno `borda`, perigo com contorno ou fundo `erro`. Definidos uma vez em `components/Controles.module.css` (`primario`, `secundario`, `perigo`, `perigoCheio`, `link`, `alerta`); as telas herdam com `composes` e só acrescentam posição. Todos com 44px de altura mínima, recuo lateral de 20px, borda de 1px e texto `corpo`/700, para primário e secundário alinharem lado a lado. Rótulos dizem a ação ("Publicar música", "Salvar alterações", "Criar playlist"). Foco visível: contorno de 3px `led` com 3px de afastamento.

### Abas

Letra / Cifra / Partitura na página da música e no "tocando agora". Aba ativa em âmbar. A aba Cifra/Partitura mostra o instrumento ("Cifra de violão, seu instrumento principal") e um seletor para trocar.

### Cartões de música

Capa quadrada, título, artista, gênero. Ao passar o mouse ou focar, aparece o botão de tocar. Música tocando: título em âmbar e um indicador de "tocando" que não depende só da cor (ícone de equalizador).

### Campos

Fundo `painel`, borda `borda`, rótulo sempre visível acima. Erro: borda e texto `erro` com a mensagem embaixo.

### Estados vazios e de erro

Vazio (`EstadoVazio`) é uma linha ainda sem paradas: à esquerda, o traço da "Linha e paradas" tracejado em `borda`, terminando num círculo só de contorno `texto-sub`; à direita, título opcional (`titulo-3`), a frase e a ação que resolve o vazio. Sem cartão de fundo e sem âmbar, porque nada ali está tocando. Dentro de uma seção que já tem título, o vazio vai sem título.

Cada vazio diz o que aconteceu e oferece a saída concreta: "Nada encontrado para “zzz”" com "Limpar busca" e "Tirar filtro de Rock"; "Nenhuma favorita ainda" com "Buscar músicas"; catálogo sem músicas com "Publicar música". Outros textos: "Letra indisponível para esta música." / "O Jamendo não respondeu. Mostrando só as músicas publicadas aqui."

Carregando listas de música (busca, Início): cartões-esqueleto (`EsqueletoMusicas`) com a forma do cartão de música, pulsando por 4,8 s e depois parados; com movimento reduzido, parados desde o início. O leitor de tela ouve "Buscando músicas…". Listas que não são de música seguem com o texto "Carregando…".

### Compartilhamento e créditos

Página da música do Jamendo mostra "Música de {artista} no Jamendo, licença {licencaNome}" (ex.: "CC BY-NC-SA 3.0") com link para a licença.

## Telas

| Tela | Conteúdo principal |
|---|---|
| Entrar / Cadastrar | Formulário central com a placa de LED logo acima, na largura dele |
| Início | Recomendações para você, Ouvidas recentemente, Novidades de quem você segue, Suas playlists |
| Busca | Campo grande, filtro por gênero, "Ordenar por" (Mais tocadas, Relevância, Nome, Mais recentes), abas Músicas / Playlists; na aba Músicas, uma grade só com publicadas e Jamendo intercaladas, sem títulos de seção nem marca de origem |
| Música | Capa, título, artista, publicador, ações (tocar, favoritar, adicionar à playlist, compartilhar, baixar), abas Letra/Cifra/Partitura, clipe quando houver, créditos |
| Tocando agora | Janela + coluna de letra/cifra/partitura + próximas paradas (esboço aprovado) |
| Playlist | Nome, dono, pública/privada, linha com as músicas como paradas, reordenar arrastando ou por teclado |
| Favoritas | Lista de músicas |
| Perfil | Foto, nome, instrumento, seguir, músicas publicadas, playlists públicas |
| Configurações | Nome, bio, foto, instrumento principal |
| Publicar / Editar | Formulário em etapas visíveis numa só página: áudio, dados, letra, capa e clipe, cifras e partituras por instrumento, permitir download |
| Painel | Total de reproduções, favoritos e seguidores; reproduções dos últimos 30 dias; tabela por música |

## Faça e não faça

### Faça

- Usar âmbar só para o que está ativo ou tocando.
- Manter formulários, busca e painel limpos, só com a paleta noturna.
- Respeitar `prefers-reduced-motion` na janela e nos cartões-esqueleto.
- Mostrar sempre a origem e o crédito das músicas do Jamendo.
- Deixar a música tocando ao trocar de tela.

### Não faça

- Não usar fonte de LED fora da placa.
- Não repetir o título da página em outro lugar da tela.
- Não pôr brilho, gradiente decorativo ou vidro desfocado em cartões e botões.
- Não fazer cartões iguais com ícone + título + texto como estrutura de página.
- Não usar rótulo em caixa alta acima de títulos.
- Não usar emoji como ícone; ícones são Lucide, traço único.
