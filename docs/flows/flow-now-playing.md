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
- Sem corredor de navegação: só janela, coluna e a barra do player (os mesmos controles).
- **Letreiro interno**: `FILA {posição}/{total}` e `TÍTULO · ARTISTA`, letras acendendo em sequência a cada música.
- **Janela**: a cidade (canvas), a capa refletida, título e artista no pé.
- **Coluna**: "Voltar", "Tela cheia", Letra (carregando / indisponível / erro) e "Próximas paradas" (a atual preenchida e as 3 seguintes; tocar numa pula para ela; na atual, toca/pausa). Na última música: "Fim da linha: esta é a última música da fila."
- Teclado: espaço toca/pausa (barra do player), setas na barra de progresso avançam/voltam 5 s, `Esc` volta (em tela cheia, o primeiro `Esc` é do navegador e só sai da tela cheia).

## Ritmo

Ver [ARCHITECTURE.md §4.3](../ARCHITECTURE.md#43-visualizador) e [DESIGN.md](../DESIGN.md) ("Ritmo"). Resumo:

- `AudioContext` criado no primeiro gesto de tocar e reaproveitado; `createMediaElementSource(audio)` → `AnalyserNode` (`fftSize = 1024`) → destino.
- A cada quadro, `medirRitmo` (função pura) devolve grave, médio, a média lenta do grave e o pulso (1 na batida, decaindo).
- O grave dá a velocidade do ônibus; a batida acende janelas, aumenta o halo dos postes, solta faróis e pulsa a interface.
- O laço só roda com música tocando ou algo ainda se movendo; o navegador o suspende com a aba escondida.

## Celular

Letreiro e janela em cima (56% da altura), coluna embaixo, rolando.

## Testes

- `Tocando.test.tsx`: sem música redireciona; mostra letra e paradas com a atual marcada; tocar numa parada pula para ela e mostra "Fim da linha".
- `ritmo.test.ts`: silêncio não pulsa; batida acima da média vira pulso 1; decaimento; grave constante não pisca; período refratário; som fraco não pulsa.
- `lugares.test.ts`: cada rota no seu lugar e o sentido da caminhada.
