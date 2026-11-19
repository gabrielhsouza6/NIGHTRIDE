import type { ReactNode } from 'react'
import estilos from './Estados.module.css'

type Props = { titulo: string; texto: string; acao?: ReactNode }

export default function EstadoVazio({ titulo, texto, acao }: Props) {
  return (
    <section className={estilos.vazio}>
      <h2 className={estilos.titulo}>{titulo}</h2>
      <p className={estilos.texto}>{texto}</p>
      {acao}
    </section>
  )
}
