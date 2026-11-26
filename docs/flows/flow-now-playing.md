# Fluxo: tocando agora

**Implementado no ciclo 2** (antecipado do ciclo 3). Modo só com a música: o passageiro sentado olhando pela janela, com o letreiro de LED interno acima dela, a letra ao lado e as próximas paradas. Cifra e partitura entram na coluna quando existirem (ciclo 3).

```mermaid
flowchart TD
    B["Barra do player<br/>'Olhar pela janela'"] --> T["/tocando"]
    J["Janela do banco (Início, música)<br/>'Olhar pela janela'"] --> T
    T --> M{"tem música<br/>na fila?"}
    M -->|não| I["volta para /"]
    M -->|sim| FS{"requestFullscreen<br/>aceito?"}
    FS -->|sim| C["tela cheia do navegador"]
    FS -->|não| C2["ocupa a janela do navegador"]
    C --> V["Janela + letreiro + coluna"]
    C2 --> V
    V -->|"pausa"| P["ônibus desacelera e para"]
    V -->|"reduced-motion"| S["cidade parada, nada pulsa"]
    V -->|"Voltar / Esc"| Back["volta para a tela anterior<br/>(música continua)"]
```

## Comportamento

- Rota `/tocando`, pública (quem ouve pela página pública da música também pode abrir). Sem música na fila: redireciona para `/`.
- O clique em "Olhar pela janela" pede tela cheia ao navegador (precisa do gesto); recusa não atrapalha. "Tela cheia" / "Sair da tela cheia" na coluna alternam depois. Sair da rota sai da tela cheia.
- Sem corredor de navegação e sem a faixa do player: os controles (anterior, tocar/pausar, próxima, posição com os tempos) ficam na janela, sob o título.
- **Letreiro interno**: `FILA {posição}/{total}` e `TÍTULO · ARTISTA`, letras acendendo em sequência a cada música.
- **Janela**: a cidade (canvas), a capa refletida, título e artista no pé.
- **Coluna**: "Voltar", "Tela cheia", Letra (carregando / indisponível / erro) e "Próximas paradas" (a atual preenchida e as 3 seguintes; tocar numa pula para ela; na atual, toca/pausa). Na última música: "Fim da linha: esta é a última música da fila."
- **Trocar de playlist** (só com conta): escolhe uma das suas playlists ou das favoritas (de outras pessoas), todas numa lista só, e "Tocar playlist" troca a fila por ela, do começo, sem sair da janela. Playlists vazias aparecem desativadas; sem nenhuma (suas ou favoritas), link para criar uma.
- Teclado: espaço toca/pausa, setas na barra de progresso avançam/voltam 5 s, `Esc` volta (em tela cheia, o primeiro `Esc` é do navegador e só sai da tela cheia).

## Ritmo

Ver [ARCHITECTURE.md §4.3](../ARCHITECTURE.md#43-visualizador) e [DESIGN.md](../DESIGN.md) ("Ritmo"). Resumo:

- `AudioContext` criado no primeiro gesto de tocar e reaproveitado; `createMediaElementSource(audio)` → `AnalyserNode` (`fftSize = 1024`, sem suavização) → destino.
- A cada quadro: detector de ataques no grave → compasso (andamento por autocorrelação, batidas previstas quando travado) → envelope da luz (`player/batida.ts`). O disparo compensa a latência da saída de som.
- O grave dá a velocidade do ônibus e o "respirar" do horizonte; a batida acende janelas, aumenta o halo dos postes, solta faróis e pulsa a interface.
- O laço só roda com música tocando ou algo ainda se movendo; o navegador o suspende com a aba escondida. Música nova, salto e pausa reiniciam o rastreamento.

## Celular

Letreiro e janela em cima (56% da altura), coluna embaixo, rolando.

## Testes

- `Tocando.test.tsx`: sem música redireciona; mostra letra e paradas com a atual marcada; letra com tempos destaca o verso da posição e credita a fonte; tocar numa parada pula para ela e mostra "Fim da linha"; sem conta não aparece a troca de playlist; escolher uma playlist toca ela do começo; as favoritas também aparecem e tocam.
- `lrc.test.ts`: leitura do formato LRC (vários tempos por linha, metadados, pausas) e o verso de cada posição.
- `batida.test.ts`: o detector acha cada bumbo e ignora silêncio, grave constante e ruído baixo; o compasso trava em batidas regulares, mantém o andamento com baixo sincopado e com bumbo faltando, não trava em fluxo sem padrão e solta quando o grave para; o envelope sobe sem salto e apaga devagar.
- `ritmo.test.ts`: escala de energia em dB e o atraso visual (adianta com saída rápida, espera com Bluetooth).
- `lugares.test.ts`: cada rota no seu lugar e o sentido da caminhada.
