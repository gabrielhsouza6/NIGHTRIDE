import estilos from './Estados.module.css'

export default function Carregando() {
  return (
    <p className={estilos.carregando} role="status" aria-live="polite">
      Carregando…
    </p>
  )
}
