/** Pede tela cheia junto do clique (os navegadores só aceitam num gesto). Recusa não atrapalha: a janela já ocupa a tela. */
export function pedirTelaCheia(): void {
  const raiz = document.documentElement
  if (!document.fullscreenElement && typeof raiz.requestFullscreen === 'function') {
    raiz.requestFullscreen().catch(() => {})
  }
}

export function sairDaTelaCheia(): void {
  if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
    document.exitFullscreen().catch(() => {})
  }
}
