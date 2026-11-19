# Fluxo: tocando agora

**Ciclo 3.** Modo em tela cheia só com a música: a janela do ônibus com luzes que reagem ao som, letra/cifra/partitura ao lado e as próximas paradas.

```mermaid
flowchart TD
    B["Barra do player<br/>botão 'Tocando agora'"] --> T["/tocando"]
    T --> FS{"requestFullscreen<br/>disponível?"}
    FS -->|sim| C["tela cheia do navegador"]
    FS -->|não| C2["ocupa a janela inteira"]
    C --> V["Visualizador ativo"]
    C2 --> V
    V -->|"pausa"| P["luzes param"]
    V -->|"reduced-motion"| S["luzes paradas sempre"]
    T -->|"Esc / Sair da tela cheia"| Back["volta para a tela anterior<br/>(música continua)"]
```

## Comportamento

- Rota `/tocando`. Abre a partir da barra do player ou tocando na capa. Sem música tocando: redireciona para `/`.
- Pede tela cheia ao navegador (`document.documentElement.requestFullscreen()`) no clique; se negado, ocupa a viewport.
- **Letreiro**: `FILA {posição}` e `TÍTULO · ARTISTA`.
- **Janela**: céu, prédios, gotas, capa refletida, título e artista. `<canvas>` desenha as luzes.
- **Coluna**: abas Letra / Cifra / Partitura ([flow-lyrics-sheets.md](flow-lyrics-sheets.md)) e "Próximas paradas" (as 3 seguintes da fila; clicar pula para ela).
- **Controles**: os mesmos da barra do player, maiores.
- Teclado: espaço toca/pausa, setas esquerda/direita voltam/avançam 5 s, `Esc` sai.

## Visualizador

- `AudioContext` criado no primeiro clique (os navegadores exigem gesto do usuário) e reaproveitado; `createMediaElementSource(audio)` → `AnalyserNode` (`fftSize = 256`) → destino.
- A cada quadro: média das faixas graves (0–8) define a velocidade das luzes; média das médias (8–40) define quantas luzes novas nascem e o brilho.
- Luzes são traços horizontais `sodio` com desfoque, nascendo à direita e saindo à esquerda.
- Pausado: luzes congeladas onde estão. `prefers-reduced-motion`: desenha um quadro estático e não anima.
- Só funciona porque o áudio vem da nossa origem ([ARCHITECTURE.md §4.3](ARCHITECTURE.md#43-visualizador)).
- Desempenho: o laço de animação só roda com a rota aberta e a aba visível (`document.visibilityState`).

## Celular

Janela em cima (altura 55%), título por cima dela, controles embaixo da janela, abas rolando abaixo.

## Testes mínimos

- Abrir `/tocando` sem música → redireciona.
- Função que transforma o vetor de frequências em velocidade/quantidade/brilho (pura, testada com Vitest).
