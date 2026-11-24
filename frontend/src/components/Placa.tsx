import { useRef } from 'react'
import { NOME_APP } from '../config'
import { usePulso } from '../player/ritmo'
import estilos from './Placa.module.css'

/** Placa de LED com o nome do app, como o letreiro na frente do ônibus. O brilho pulsa com a batida da música. */
export default function Placa({ className }: { className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  usePulso(ref)
  return (
    <p ref={ref} className={className ? `${estilos.placa} ${className}` : estilos.placa} title={NOME_APP}>
      {NOME_APP}
    </p>
  )
}
