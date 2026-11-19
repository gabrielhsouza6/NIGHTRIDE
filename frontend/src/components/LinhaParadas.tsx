import { ArrowDown, ArrowUp, Play, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { PlaylistItemResponse } from '../api/tipos'
import estilos from './LinhaParadas.module.css'

type Props = {
  itens: PlaylistItemResponse[]
  /** Id da música que está tocando; a parada dela fica preenchida (música repetida marca todas as paradas dela). */
  atualId: number | null
  editavel: boolean
  /** Enquanto uma gravação está em curso, mover ou remover ficam desativados. */
  bloquearMover?: boolean
  bloquearRemover?: boolean
  aoRemover?: (item: PlaylistItemResponse) => void
  aoMover?: (deIndice: number, paraIndice: number) => void
  /** Tocar a partir desta parada. Sem ele, o botão de tocar não aparece. */
  aoTocar?: (item: PlaylistItemResponse) => void
}

type Acao = 'subir' | 'descer' | 'remover'

function formatarDuracao(segundos: number): string {
  const total = Math.round(segundos)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Lista vertical com o traço âmbar da rota e uma parada (círculo) por música. */
export default function LinhaParadas({ itens, atualId, editavel, bloquearMover, bloquearRemover, aoRemover, aoMover, aoTocar }: Props) {
  const botoes = useRef(new Map<string, HTMLButtonElement>())
  const [foco, setFoco] = useState<{ itemId: number; acao: Acao } | null>(null)
  const [arrastando, setArrastando] = useState<number | null>(null)
  const [sobre, setSobre] = useState<number | null>(null)

  // Depois de mover, o foco fica no mesmo botão do item movido (ele mudou de lugar na lista).
  useEffect(() => {
    if (!foco) return
    botoes.current.get(`${foco.itemId}-${foco.acao}`)?.focus()
    setFoco(null)
  }, [foco, itens])

  function mover(indice: number, destino: number, acao: Acao) {
    if (bloquearMover || destino < 0 || destino >= itens.length) return
    setFoco({ itemId: itens[indice].itemId, acao })
    aoMover?.(indice, destino)
  }

  function guardar(chave: string) {
    return (el: HTMLButtonElement | null) => {
      if (el) botoes.current.set(chave, el)
      else botoes.current.delete(chave)
    }
  }

  function terminarArrasto() {
    setArrastando(null)
    setSobre(null)
  }

  return (
    <ol className={estilos.linha}>
      {itens.map((item, indice) => {
        const m = item.musica
        const atual = atualId === m.id
        const primeiro = indice === 0
        const ultimo = indice === itens.length - 1
        const classes = [
          estilos.parada,
          atual ? estilos.atual : '',
          editavel ? estilos.arrastavel : '',
          arrastando === indice ? estilos.arrastado : '',
          sobre === indice && arrastando !== null && arrastando !== indice ? estilos.alvo : '',
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <li
            key={item.itemId}
            className={classes}
            aria-current={atual ? 'true' : undefined}
            draggable={editavel || undefined}
            onDragStart={
              editavel
                ? (e) => {
                    setArrastando(indice)
                    e.dataTransfer?.setData('text/plain', String(item.itemId))
                    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
                  }
                : undefined
            }
            onDragOver={
              editavel
                ? (e) => {
                    if (arrastando === null) return
                    e.preventDefault()
                    setSobre(indice)
                  }
                : undefined
            }
            onDrop={
              editavel
                ? (e) => {
                    e.preventDefault()
                    if (arrastando !== null && arrastando !== indice && !bloquearMover) aoMover?.(arrastando, indice)
                    terminarArrasto()
                  }
                : undefined
            }
            onDragEnd={editavel ? terminarArrasto : undefined}
          >
            <div className={estilos.texto}>
              <Link to={`/musica/${m.id}`} className={estilos.titulo}>
                {m.titulo}
              </Link>
              <span className={estilos.artista}>{m.artista}</span>
            </div>
            {m.duracaoSegundos !== null && (
              <span className={`${estilos.duracao} numeros`}>{formatarDuracao(m.duracaoSegundos)}</span>
            )}
            <div className={estilos.acoes}>
              {aoTocar && (
                <button
                  type="button"
                  className={estilos.botao}
                  aria-label={`Tocar ${m.titulo}`}
                  onClick={() => aoTocar(item)}
                >
                  <Play size={18} fill="currentColor" aria-hidden="true" />
                </button>
              )}
              {editavel && (
                <>
                  <button
                    type="button"
                    ref={guardar(`${item.itemId}-subir`)}
                    className={estilos.botao}
                    aria-label={`Subir ${m.titulo}`}
                    aria-disabled={primeiro || bloquearMover}
                    onClick={() => mover(indice, indice - 1, 'subir')}
                  >
                    <ArrowUp size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    ref={guardar(`${item.itemId}-descer`)}
                    className={estilos.botao}
                    aria-label={`Descer ${m.titulo}`}
                    aria-disabled={ultimo || bloquearMover}
                    onClick={() => mover(indice, indice + 1, 'descer')}
                  >
                    <ArrowDown size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={estilos.botao}
                    aria-label={`Remover ${m.titulo}`}
                    aria-disabled={bloquearRemover}
                    onClick={() => !bloquearRemover && aoRemover?.(item)}
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
