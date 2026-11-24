import { useRef } from 'react'
import { usePulso } from '../player/ritmo'
import estilos from './LetreiroLed.module.css'

/** Atraso máximo da última letra: títulos longos não fazem esperar. */
const ULTIMA_LETRA_MS = 900

function Letras({ texto, inicio }: { texto: string; inicio: number }) {
  const passo = Math.min(28, ULTIMA_LETRA_MS / Math.max(1, texto.length))
  return (
    <>
      {Array.from(texto).map((letra, i) => (
        <span key={i} className={estilos.letra} style={{ animationDelay: `${Math.round(inicio + i * passo)}ms` }}>
          {letra}
        </span>
      ))}
    </>
  )
}

/**
 * O letreiro de LED de dentro do ônibus: linha à esquerda, destino (música e artista) à direita.
 * A cada troca de música as letras acendem uma a uma, como os pontos de um painel. O brilho pulsa na batida.
 * Quem muda `chave` (o id da música) reinicia a animação.
 */
export default function LetreiroLed({ linha, destino, chave }: { linha: string; destino: string; chave: string | number }) {
  const ref = useRef<HTMLDivElement>(null)
  usePulso(ref)
  return (
    <div ref={ref} className={estilos.letreiro}>
      <p className={estilos.textoAcessivel}>
        {linha}. {destino}
      </p>
      <p key={chave} className={estilos.painel} aria-hidden="true" title={destino}>
        <span className={estilos.linha}>
          <Letras texto={linha.toUpperCase()} inicio={0} />
        </span>
        <span className={estilos.destino}>
          <Letras texto={destino.toUpperCase()} inicio={120} />
        </span>
      </p>
    </div>
  )
}
