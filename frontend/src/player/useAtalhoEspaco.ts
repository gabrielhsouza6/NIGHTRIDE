import { useEffect } from 'react'

/** Espaço só alterna quando o foco não está num controle que usa a tecla (texto, botão, link). */
function espacoLivre(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return true
  if (alvo.isContentEditable) return false
  const tag = alvo.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return false
  if (tag === 'INPUT') return (alvo as HTMLInputElement).type === 'range'
  return true
}

/** Espaço toca/pausa em qualquer tela, enquanto há música. Montado por quem mostra os controles (uma vez por tela). */
export function useAtalhoEspaco(ativo: boolean, alternar: () => void): void {
  useEffect(() => {
    if (!ativo) return
    function aoTeclar(e: KeyboardEvent) {
      if (e.code !== 'Space' || e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (!espacoLivre(e.target)) return
      e.preventDefault()
      alternar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [ativo, alternar])
}
