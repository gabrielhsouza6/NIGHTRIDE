import { Fragment, useRef, type KeyboardEvent } from 'react'
import estilos from './AbasJanela.module.css'

export type IdAba = 'letra' | 'paradas' | 'playlists'

type Props = {
  abas: { id: IdAba; rotulo: string }[]
  ativa: IdAba
  aoTrocar: (id: IdAba) => void
}

/**
 * As abas da janela: texto separado por barras, a ativa em âmbar com sublinhado.
 * Só a aba ativa entra na ordem do Tab; as setas trocam e focam, Home e End vão às pontas.
 */
export default function AbasJanela({ abas, ativa, aoTrocar }: Props) {
  const botoes = useRef(new Map<IdAba, HTMLButtonElement>())

  function ir(indice: number) {
    const alvo = abas[(indice + abas.length) % abas.length]
    botoes.current.get(alvo.id)?.focus()
    aoTrocar(alvo.id)
  }

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    const atual = abas.findIndex((a) => a.id === ativa)
    if (e.key === 'ArrowRight') ir(atual + 1)
    else if (e.key === 'ArrowLeft') ir(atual - 1)
    else if (e.key === 'Home') ir(0)
    else if (e.key === 'End') ir(abas.length - 1)
    else return
    e.preventDefault()
  }

  return (
    <div className={estilos.abas} role="tablist" aria-label="O que ver na janela" onKeyDown={aoTeclar}>
      {abas.map((aba, i) => (
        <Fragment key={aba.id}>
          {i > 0 && (
            <span className={estilos.separador} aria-hidden="true">
              |
            </span>
          )}
          <button
            ref={(el) => {
              if (el) botoes.current.set(aba.id, el)
              else botoes.current.delete(aba.id)
            }}
            type="button"
            role="tab"
            id={`aba-${aba.id}`}
            className={estilos.aba}
            aria-selected={aba.id === ativa}
            aria-controls={`painel-${aba.id}`}
            tabIndex={aba.id === ativa ? 0 : -1}
            onClick={() => aoTrocar(aba.id)}
          >
            {aba.rotulo}
          </button>
        </Fragment>
      ))}
    </div>
  )
}
