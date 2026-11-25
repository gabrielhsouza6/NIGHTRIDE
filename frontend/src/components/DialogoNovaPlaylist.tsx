import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ErroApi } from '../api/cliente'
import { criarPlaylist } from '../api/playlists'
import type { PlaylistResumo } from '../api/tipos'
import Campo from './Campo'
import estilos from './DialogoNovaPlaylist.module.css'

type Props = {
  aberto: boolean
  /** Fechou por Escape, Cancelar, clique no fundo ou criação: quem abriu devolve o foco. */
  aoFechar: () => void
  aoCriar: (nova: PlaylistResumo) => void
}

const ERRO_GERAL = 'Não foi possível concluir. Tente de novo.'

function mensagemDe(e: unknown): string {
  if (e instanceof ErroApi && e.campos.nome) return e.campos.nome
  return e instanceof ErroApi && e.message ? e.message : ERRO_GERAL
}

/** Janela nativa: showModal prende o foco e o Escape fecha. O formulário só existe enquanto ela está aberta. */
export default function DialogoNovaPlaylist({ aberto, aoFechar, aoCriar }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const apertouNoFundo = useRef(false)
  const idTitulo = useId()

  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (aberto && !dialogo.open) {
      dialogo.showModal()
      dialogo.querySelector('input')?.focus()
    } else if (!aberto && dialogo.open) {
      dialogo.close()
    }
  }, [aberto])

  return (
    <dialog
      ref={ref}
      className={estilos.dialogo}
      aria-labelledby={idTitulo}
      onClose={aoFechar}
      // O fundo escurecido é o próprio <dialog>: só fecha se o clique começou e terminou nele.
      onMouseDown={(e) => {
        apertouNoFundo.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (apertouNoFundo.current && e.target === e.currentTarget) ref.current?.close()
        apertouNoFundo.current = false
      }}
    >
      {aberto && (
        <Formulario idTitulo={idTitulo} aoCriar={aoCriar} fechar={() => ref.current?.close()} />
      )}
    </dialog>
  )
}

type PropsFormulario = { idTitulo: string; aoCriar: (nova: PlaylistResumo) => void; fechar: () => void }

function Formulario({ idTitulo, aoCriar, fechar }: PropsFormulario) {
  const [nome, setNome] = useState('')
  const [erroNome, setErroNome] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function criar(e: FormEvent) {
    e.preventDefault()
    if (ocupado) return
    const limpo = nome.trim()
    if (!limpo) {
      setErroNome('Dê um nome à playlist.')
      return
    }
    setErroNome('')
    setErro('')
    setOcupado(true)
    try {
      const nova = await criarPlaylist({ nome: limpo })
      aoCriar({
        id: nova.id,
        nome: nova.nome,
        publica: nova.publica,
        donoUsername: nova.dono.username,
        totalMusicas: nova.itens.length,
      })
      fechar()
    } catch (err) {
      setErro(mensagemDe(err))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <form className={estilos.corpo} onSubmit={criar} noValidate>
      <h2 id={idTitulo} className={estilos.titulo}>
        Nova playlist
      </h2>
      <Campo
        rotulo="Nome da playlist"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        erro={erroNome}
        maxLength={80}
        autoComplete="off"
      />
      {erro && (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      )}
      <div className={estilos.acoes}>
        <button type="submit" className={estilos.primario} aria-disabled={ocupado}>
          Criar
        </button>
        <button type="button" className={estilos.secundario} onClick={fechar}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
