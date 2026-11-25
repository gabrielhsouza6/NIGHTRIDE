import type { ReactNode } from 'react'
import { Link } from 'react-router'
import estilos from './ItemPlaylist.module.css'

export function ListaPlaylists({ children }: { children: ReactNode }) {
  return <ul className={estilos.lista}>{children}</ul>
}

type Props = {
  para: string
  nome: string
  /** A linha de baixo; cada tela diz o que importa ali (o dono ou a visibilidade). */
  meta: string
  state?: unknown
}

/** Uma playlist em lista. Uma só aparência para a busca, "Suas playlists" e "Favoritas". */
export default function ItemPlaylist({ para, nome, meta, state }: Props) {
  return (
    <li>
      <Link to={para} state={state} className={estilos.item}>
        <span className={estilos.nome}>{nome}</span>
        <span className={estilos.meta}>{meta}</span>
      </Link>
    </li>
  )
}
