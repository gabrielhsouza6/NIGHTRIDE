import { NOME_APP } from '../config'
import estilos from './Placa.module.css'

/** Placa de LED com o nome do app, como o número da linha na frente do ônibus. É a única fonte de LED da interface. */
export default function Placa({ className }: { className?: string }) {
  return (
    <p className={className ? `${estilos.placa} ${className}` : estilos.placa} title={NOME_APP}>
      {NOME_APP}
    </p>
  )
}
