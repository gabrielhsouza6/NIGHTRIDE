import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import estilos from './Letreiro.module.css'

type Props = { linha: string; destino: string }

/** Faixa de LED no topo. O destino longo rola devagar; com movimento reduzido, termina em reticências. */
export default function Letreiro({ linha, destino }: Props) {
  const caixaRef = useRef<HTMLDivElement>(null)
  const textoRef = useRef<HTMLSpanElement>(null)
  const [excesso, setExcesso] = useState(0)

  useLayoutEffect(() => {
    const caixa = caixaRef.current
    const texto = textoRef.current
    if (!caixa || !texto) return
    const medir = () => setExcesso(Math.max(0, Math.ceil(texto.scrollWidth - caixa.clientWidth)))
    medir()
    if (typeof ResizeObserver === 'undefined') return
    const observador = new ResizeObserver(medir)
    observador.observe(caixa)
    return () => observador.disconnect()
  }, [destino])

  const rola = excesso > 0
  // Velocidade constante (cerca de 40px/s) mais uma pausa em cada ponta.
  const duracao = Math.max(6, excesso / 40 + 4)
  const variaveis = { '--deslocamento': `-${excesso}px`, '--duracao': `${duracao}s` } as CSSProperties

  return (
    <header className={estilos.letreiro}>
      <span className={estilos.linha}>{linha}</span>
      <div ref={caixaRef} className={estilos.destino}>
        <span
          ref={textoRef}
          className={rola ? `${estilos.texto} ${estilos.rola}` : estilos.texto}
          style={rola ? variaveis : undefined}
          title={rola ? destino : undefined}
        >
          {destino}
        </span>
      </div>
    </header>
  )
}
