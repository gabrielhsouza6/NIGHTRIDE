# Design

Mundo visual escolhido: **Janela do ônibus**. O app deve ser responsivo e cobrir todos os estados de cada tela.

## Visão geral

Ouvir música como quem volta para casa de ônibus à noite, de fone: a cidade passa pela janela, um letreiro de LED diz para onde se vai, as próximas paradas estão marcadas na linha. O app é escuro porque a cena é noturna e íntima, não por moda.

O mundo aparece em três lugares e só neles:

- **O letreiro de LED** no topo de cada tela carrega o título da página (e, no "tocando agora", a música).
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
- **`letreiro-fundo` #050505**: fundo do letreiro.
- **`erro` #ff7a6b**: mensagens de erro, sempre com texto explicando.

### Regras

- **Âmbar é estado.** Se algo âmbar não está ativo, está errado.
- **Só existe tema escuro.** A cena é noturna; não há tema claro.

## Tipografia

- **Doto** (pontos de LED) só no letreiro: título da página e música no topo. Nunca em parágrafo, botão ou formulário.
- **Hanken Grotesk** para todo o resto.

### Hierarquia

- `letreiro` 44px/900: título no letreiro (em telas pequenas, 28px).
- `titulo-1` 72px/700: título da música no "tocando agora" e na página da música (36px no celular).
- `titulo-2` 32px/700: título de seção e de página de playlist/perfil.
- `titulo-3` 22px/600: título de cartão, nome de música em lista destacada.
- `corpo` 16px/400: texto geral.
- `letra` 22px/400, entrelinha 1,6: letra da música.
- `pequeno` 15px/600: metadados, abas, tempo.

### Regras

- Tempo, contagens e números do painel usam `font-variant-numeric: tabular-nums`.
- Frases em caixa normal (sentence case). Caixa alta só dentro do letreiro, como num letreiro de verdade.
- Medida de texto corrido: até 70 caracteres.

## Layout

- **Desktop (≥ 1024px):** letreiro no topo (88px), trilho de navegação à esquerda (ícone + rótulo), conteúdo ao centro, barra do player fixa embaixo (96px, com 28px de margem das bordas).
- **Tablet (640–1023px):** trilho vira só ícones.
- **Celular (< 640px):** letreiro menor (64px), navegação em barra inferior, barra do player compacta logo acima dela (capa, título, play); tocar na barra abre o "tocando agora".
- Margens laterais: 40px desktop, 16px celular. Espaçamentos da escala de `tokens.css`.
- "Tocando agora" desktop: janela à esquerda ocupando o espaço livre, coluna de 428px à direita com letra/cifra/partitura e as próximas paradas. No celular, janela em cima e as abas embaixo, rolando.

## Elevação e profundidade

- A profundidade vem da janela: moldura interna (`inset 0 0 0 10px`) e sombra `0 20px 40px rgba(0,0,0,.5)`.
- Cartões não têm sombra; separam-se do fundo pela cor `superficie`.
- Brilho (glow) só em fontes de luz reais do mundo: texto do letreiro e luzes de poste. Nada mais brilha.

## Formas

- Janela: cantos de 28px (`lg`), como a janela de um ônibus.
- Cartões e barra do player: 18px (`md`).
- Campos e botões retangulares: 8px (`sm`).
- Play, abas e chips: pílula.

## Componentes

### Letreiro

Faixa preta no topo com texto de LED âmbar. À esquerda o "número da linha" (contexto curto, como `INÍCIO`, `BUSCA`, `FILA 3`), à direita o destino (título da página ou, no "tocando agora", `MÚSICA · ARTISTA`). Texto longo rola devagar como letreiro real; com `prefers-reduced-motion`, corta com reticências.

### Barra do player

Painel inferior fixo: anterior, play/pausa (`botao-play`), próxima, tempo atual, barra de progresso (traço âmbar sobre `borda`), duração, favoritar, abrir "tocando agora". Capa pequena e título à esquerda. Teclado: espaço toca/pausa quando o foco não está num campo; setas avançam 5 s na barra de progresso.

### Linha e paradas

Lista vertical com um traço âmbar à esquerda e um círculo por música. A parada atual é preenchida de âmbar; as outras, só contorno. Usada na fila do "tocando agora" e nas playlists.

### Janela (assinatura)

O "tocando agora": céu `vidro`, silhueta de prédios, gotas no vidro, a capa refletida no canto, título grande embaixo. O `<canvas>` desenha as luzes de poste (`sodio`) passando; a energia do áudio controla velocidade, quantidade e brilho. Pausado: luzes param onde estão. `prefers-reduced-motion`: luzes paradas sempre.

### Botões

Primário claro (`botao-primario`), secundário com contorno `borda`. Rótulos dizem a ação ("Publicar música", "Salvar alterações", "Criar playlist"). Foco visível: contorno de 3px `led` com 3px de afastamento.

### Abas

Letra / Cifra / Partitura na página da música e no "tocando agora". Aba ativa em âmbar. A aba Cifra/Partitura mostra o instrumento ("Cifra de violão, seu instrumento principal") e um seletor para trocar.

### Cartões de música

Capa quadrada, título, artista, gênero. Ao passar o mouse ou focar, aparece o botão de tocar. Música tocando: título em âmbar e um indicador de "tocando" que não depende só da cor (ícone de equalizador).

### Campos

Fundo `painel`, borda `borda`, rótulo sempre visível acima. Erro: borda e texto `erro` com a mensagem embaixo.

### Estados vazios e de erro

Frases diretas que dizem o que fazer: "Nenhuma favorita ainda. Toque no coração de uma música para guardá-la aqui." / "Letra indisponível para esta música." / "O Jamendo não respondeu. Mostrando só as músicas publicadas aqui."

### Compartilhamento e créditos

Página da música do Jamendo mostra "Música de {artista} no Jamendo, licença {licencaNome}" (ex.: "CC BY-NC-SA 3.0") com link para a licença.

## Telas

| Tela | Conteúdo principal |
|---|---|
| Entrar / Cadastrar | Formulário central sobre a janela desfocada; letreiro `BEM-VINDO` |
| Início | Recomendações para você, Ouvidas recentemente, Novidades de quem você segue, Suas playlists |
| Busca | Campo grande, filtro por gênero, abas Músicas / Playlists; na aba Músicas, seções "Publicadas Aqui" e "Músicas Populares" (Jamendo) |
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
- Respeitar `prefers-reduced-motion` no letreiro e na janela.
- Mostrar sempre a origem e o crédito das músicas do Jamendo.
- Deixar a música tocando ao trocar de tela.

### Não faça

- Não usar fonte de LED fora do letreiro.
- Não pôr brilho, gradiente decorativo ou vidro desfocado em cartões e botões.
- Não fazer cartões iguais com ícone + título + texto como estrutura de página.
- Não usar rótulo em caixa alta acima de títulos.
- Não usar emoji como ícone; ícones são Lucide, traço único.
