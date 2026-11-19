import type { ReactNode } from 'react'
import type { MusicaResumo } from '../api/tipos'
import CartaoMusica from './CartaoMusica'
import estilos from './ListaMusicas.module.css'

type Props = {
  musicas: MusicaResumo[]
  /** Mostrado quando a lista está vazia. */
  vazio: ReactNode
  /** valor do gênero → rótulo */
  rotulos?: Record<string, string>
}

/** Grade de cartões; a própria lista é a fila de quem toca. */
export default function ListaMusicas({ musicas, vazio, rotulos }: Props) {
  if (musicas.length === 0) return <>{vazio}</>
  return (
    <ul className={estilos.grade}>
      {musicas.map((m) => (
        <li key={m.id} className={estilos.item}>
          <CartaoMusica musica={m} lista={musicas} generoRotulo={rotulos?.[m.genero]} />
        </li>
      ))}
    </ul>
  )
}
