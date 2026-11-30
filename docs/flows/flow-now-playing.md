# Fluxo: tocando agora

**Implementado no ciclo 2** (antecipado do ciclo 3); na versão atual a janela ocupa a tela inteira. Modo só com a música: o passageiro sentado olhando pela janela, com capa, título e controles à esquerda e, à direita, as abas Letra, Paradas e Playlists. Cifra e partitura entram nas abas quando existirem (ciclo 3).

```mermaid
flowchart TD
    B["Barra do player<br/>'Olhar pela janela'"] --> T["/tocando"]
    J["Janela do banco (Início, música)<br/>'Olhar pela janela'"] --> T
    T --> M{"tem música<br/>na fila?"}
    M -->|não| I["volta para /"]
    M -->|sim| FS{"requestFullscreen<br/>aceito?"}
    FS -->|sim| C["tela cheia do navegador"]
    FS -->|não| C2["ocupa a janela do navegador"]
    C --> V["Janela na tela inteira + abas"]
    C2 --> V
    V -->|"pausa"| P["ônibus desacelera e para"]
    V -->|"reduced-motion"| S["cidade parada, nada pulsa"]
    V -->|"Voltar / Esc"| Back["volta para a tela anterior<br/>(música continua)"]
```

## Comportamento

- Rota `/tocando`, pública (quem ouve pela página pública da música também pode abrir). Sem música na fila: redireciona para `/`.
- O clique em "Olhar pela janela" (barra do player ou janela do banco) pede tela cheia ao navegador (precisa do gesto); recusa não atrapalha. Esta tela não tem botão de tela cheia: sair dela é pelo `Esc` do navegador. Sair da rota sai da tela cheia.
- Sem corredor de navegação e sem a faixa do player: os controles (anterior, tocar/pausar, próxima, posição com os tempos) ficam no pé da tela, na largura toda.
- Nesta tela não há reticências: título e artista quebram a linha e nada é cortado. Título com mais de 28 caracteres ganha um teto de tamanho menor (`data-longo`). A capa tem `min(44vh, max(120px, calc(100vh - 370px)), 30vw, 440px)` a partir de 720px de largura.
- **Janela**: a cidade (canvas) ocupa a tela inteira, com moldura e véu escuro. À esquerda, capa, título e artista.
- **Imersão**: o véu fica mais escuro nesta tela (mais forte à direita e no pé). Capa, título e artista, abas, "Voltar", anterior/próxima, barra de posição e o conteúdo do painel ficam com opacidade 0,8 e voltam a 1 quando o ponteiro ou o foco chega ao bloco (250 ms). O botão de tocar, a linha cantada atual e o painel de letra com tempos ficam sempre em 1. Com movimento reduzido, a troca é imediata.
- **Abas**, à direita, centradas sobre o painel: Letra, Paradas e Playlists. A aba inicial é Letra; a escolhida continua ao trocar de música. A partir de 720px as abas ficam logo acima do conteúdo do painel, não coladas na borda de cima.
- **"Voltar"** fica no topo, só como seta, sem texto visível; o nome acessível é "Voltar".
- **Letra**: carregando, indisponível ou erro, como antes. Com tempos, os versos são centrados e a lista rola sozinha mantendo o verso atual perto do meio; sem tempos, a letra fica centrada e rola à mão, dentro do painel.
- **Paradas**: "Fila N de M" e a lista (`ParadasJanela`): a parada anterior (se houver), a atual e até 4 seguintes. Cada parada é um botão da linha inteira, com capa de 40px (ou as iniciais), título, artista e duração (a duração some no celular). A atual tem ponto âmbar, título âmbar e "· tocando" ou "· pausada" depois do artista, com `aria-current`; clicar nela toca/pausa, e clicar numa das outras pula para ela. As paradas entram em sequência quando a aba abre. Na última música: "Fim da linha: esta é a última música da fila."
- **Playlists** (só com conta; sem conta a aba não aparece): duas listas, "Suas playlists" e "Favoritas de outras pessoas" (cada grupo só aparece se tiver itens), com o botão "Tocar" em cada playlist. Tocar troca a fila pela playlist, do começo, sem sair da janela. Playlist vazia fica desativada; sem nenhuma, link para criar uma.
- Teclado: espaço toca/pausa (não quando o foco está numa aba); setas trocam de aba quando o foco está nelas (Home e End vão para a primeira e a última); setas na barra de progresso avançam/voltam 5 s; `Esc` volta (em tela cheia, o primeiro `Esc` é do navegador e só sai da tela cheia).

## Ritmo

Ver [ARCHITECTURE.md §4.3](../ARCHITECTURE.md#43-visualizador) e [DESIGN.md](../DESIGN.md) ("Ritmo"). Resumo:

- `AudioContext` criado no primeiro gesto de tocar e reaproveitado; `createMediaElementSource(audio)` → `AnalyserNode` (`fftSize = 1024`, sem suavização) → destino.
- A cada quadro: detector de ataques no grave → compasso (andamento por autocorrelação, batidas previstas quando travado) → envelope da luz (`player/batida.ts`). O disparo compensa a latência da saída de som.
- O grave dá a velocidade do ônibus e o "respirar" do horizonte; a batida acende janelas, aumenta o halo dos postes, solta faróis e pulsa a interface.
- O laço só roda com música tocando ou algo ainda se movendo; o navegador o suspende com a aba escondida. Música nova, salto e pausa reiniciam o rastreamento.

## Celular

Abaixo de 720px (`max-width: 719px`): "Voltar" (só a seta) no topo; capa de 88px com título e artista ao lado, sem reticências; abas centradas; o painel da aba ocupa o resto da tela e rola por dentro, nunca a página; a letra usa `--tam-letra-janela`, como no desktop; a barra de posição fica acima dos três botões, centrados.

## Testes

- `Tocando.test.tsx` (29 testes):
  - "sem música tocando, volta para o banco"
  - "abre na aba Letra e troca de aba pelo clique e pelas setas"
  - "só a aba ativa entra na ordem do Tab"
  - "espaço sobre uma aba não toca nem pausa a música, mas fora de um controle sim"
  - "sem conta só há as abas Letra e Paradas"
  - "com conta há também a aba Playlists, depois de Paradas"
  - "a aba Paradas mostra a posição na fila e continua escolhida ao trocar de música"
  - "Voltar é só um ícone, sem texto visível, e não há botão de tela cheia"
  - "a aba Paradas não tem o título \"Próximas paradas\" e mantém a posição na fila"
  - "a aba Playlists não tem o título \"Trocar de playlist\" e mantém os grupos"
  - "mostra capa, título e artista da música e os controles na janela"
  - "ao trocar de música o bloco da música tem uma só capa e só os nomes da nova"
  - "mostra a letra e, na aba Paradas, as próximas paradas com a atual marcada"
  - "a aba Paradas mostra a parada anterior, a atual e até quatro seguintes"
  - "a parada atual diz que está tocando e clicar nela pausa e depois toca de novo"
  - "letra com tempos destaca o verso da posição atual e credita a fonte"
  - "a letra sem tempos fica no painel da aba Letra, que é quem rola"
  - "a letra com tempos tira a rolagem do painel: quem rola é a lista de versos"
  - "letra reconhecida do áudio avisa que pode ter erros"
  - "marca a palavra cantada e não mostra as marcas de tempo"
  - "o palco marca o refrão"
  - "nos saltos de posição os versos passados ficam cantados e os futuros limpos"
  - "tocar numa parada pula para ela"
  - "título longo ganha o teto menor (data-longo) e nada é cortado com reticências"
  - "sem conta não oferece a aba de trocar de playlist"
  - "escolher uma playlist toca ela do começo, sem sair da janela"
  - "separa as suas playlists das favoritas de outras pessoas"
  - "só mostra o grupo que tem playlists"
  - "enquanto abre uma playlist o botão dela fica ocupado e os outros desativados"
- `lrc.test.ts`: leitura do formato LRC (vários tempos por linha, metadados, pausas) e o verso de cada posição.
- `batida.test.ts`: o detector acha cada bumbo e ignora silêncio, grave constante e ruído baixo; o compasso trava em batidas regulares, mantém o andamento com baixo sincopado e com bumbo faltando, não trava em fluxo sem padrão e solta quando o grave para; o envelope sobe sem salto e apaga devagar.
- `ritmo.test.ts`: escala de energia em dB e o atraso visual (adianta com saída rápida, espera com Bluetooth).
- `lugares.test.ts`: cada rota no seu lugar e o sentido da caminhada.
