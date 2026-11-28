import { useEffect, useId, useRef, useState } from 'react'
import { ErroApi } from '../../api/cliente'
import { apagarMusica } from '../../api/musicas'
import type { PainelMusica } from '../../api/tipos'
import estilos from './DialogoApagarMusica.module.css'

type Props = {
  /** Música a confirmar; null fecha a janela. */
  musica: PainelMusica | null
  /** Fechou sem apagar (Escape, Cancelar ou clique no fundo). */
  aoFechar: () => void
  /** O servidor apagou a música. */
  aoApagar: (musica: PainelMusica) => void
}

const ERRO_GERAL = 'Não foi possível apagar a música. Tente de novo.'

/** Confirmação de apagar, na janela nativa: showModal prende o foco e o Escape fecha. */
export default function DialogoApagarMusica({ musica, aoFechar, aoApagar }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const apertouNoFundo = useRef(false)
  const apagada = useRef(false)
  /** Pedido em andamento: nada fecha a janela (o pedido não é cancelado, então o resultado precisa aparecer). */
  const ocupado = useRef(false)
  const idTitulo = useId()
  const idTexto = useId()

  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (musica && !dialogo.open) {
      apagada.current = false
      ocupado.current = false
      dialogo.showModal()
      // Ação destrutiva: o foco começa em Cancelar.
      dialogo.querySelector<HTMLButtonElement>('[data-cancelar]')?.focus()
    } else if (!musica && dialogo.open) {
      dialogo.close()
    }
  }, [musica])

  return (
    <dialog
      ref={ref}
      className={estilos.dialogo}
      aria-labelledby={idTitulo}
      aria-describedby={idTexto}
      onCancel={(e) => {
        if (ocupado.current) e.preventDefault()
      }}
      onClose={() => {
        if (!apagada.current) aoFechar()
      }}
      onMouseDown={(e) => {
        apertouNoFundo.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (apertouNoFundo.current && e.target === e.currentTarget && !ocupado.current) ref.current?.close()
        apertouNoFundo.current = false
      }}
    >
      {musica && (
        <Confirmacao
          key={musica.id}
          musica={musica}
          idTitulo={idTitulo}
          idTexto={idTexto}
          fechar={() => ref.current?.close()}
          marcarOcupado={(valor) => {
            ocupado.current = valor
          }}
          aoApagar={(m) => {
            apagada.current = true
            aoApagar(m)
          }}
        />
      )}
    </dialog>
  )
}

type PropsConfirmacao = {
  musica: PainelMusica
  idTitulo: string
  idTexto: string
  fechar: () => void
  marcarOcupado: (ocupado: boolean) => void
  aoApagar: (musica: PainelMusica) => void
}

function Confirmacao({ musica, idTitulo, idTexto, fechar, marcarOcupado, aoApagar }: PropsConfirmacao) {
  const [erro, setErro] = useState('')
  const [apagando, setApagando] = useState(false)

  async function apagar() {
    if (apagando) return
    setErro('')
    setApagando(true)
    marcarOcupado(true)
    try {
      await apagarMusica(musica.id)
      aoApagar(musica)
    } catch (e) {
      marcarOcupado(false)
      setErro(e instanceof ErroApi && e.message ? e.message : ERRO_GERAL)
      setApagando(false)
    }
  }

  return (
    <div className={estilos.corpo}>
      <h2 id={idTitulo} className={estilos.titulo}>
        Apagar música
      </h2>
      <p id={idTexto} className={estilos.texto}>
        {`Apagar “${musica.titulo}”? Isso tira a música de todas as playlists.`}
      </p>
      {erro && (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      )}
      <div className={estilos.acoes}>
        <button type="button" className={estilos.perigoCheio} aria-disabled={apagando} onClick={() => void apagar()}>
          {apagando ? 'Apagando…' : 'Sim, apagar'}
        </button>
        <button type="button" className={estilos.secundario} data-cancelar disabled={apagando} onClick={fechar}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
