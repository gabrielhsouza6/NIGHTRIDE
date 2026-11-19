import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ErroApi } from '../api/cliente'
import { adicionarMusica, criarPlaylist, minhasPlaylists } from '../api/playlists'
import type { PlaylistResumo } from '../api/tipos'
import Campo from './Campo'
import estilos from './DialogoAdicionarPlaylist.module.css'

type Props = { musicaId: number; aberto: boolean; aoFechar: () => void }

const ERRO_GERAL = 'Não foi possível concluir. Tente de novo.'

function mensagemDe(e: unknown): string {
  if (e instanceof ErroApi && e.campos.nome) return e.campos.nome
  return e instanceof ErroApi && e.message ? e.message : ERRO_GERAL
}

/** Diálogo nativo: showModal prende o foco e o Escape fecha. O foco volta a quem abriu. */
export default function DialogoAdicionarPlaylist({ musicaId, aberto, aoFechar }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const origem = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    if (aberto && !dialogo.open) {
      origem.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      dialogo.showModal()
    } else if (!aberto && dialogo.open) {
      dialogo.close()
    }
  }, [aberto])

  // Fechou por Escape, pelo botão ou pelo pai: devolve o foco e avisa o pai.
  function aoFecharNativo() {
    origem.current?.focus()
    origem.current = null
    aoFechar()
  }

  return (
    <dialog ref={ref} className={estilos.dialogo} aria-labelledby="titulo-dialogo-playlist" onClose={aoFecharNativo}>
      {aberto && <Conteudo musicaId={musicaId} fechar={() => ref.current?.close()} />}
    </dialog>
  )
}

type Situacao = 'carregando' | 'ok' | 'erro'

function Conteudo({ musicaId, fechar }: { musicaId: number; fechar: () => void }) {
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [playlists, setPlaylists] = useState<PlaylistResumo[]>([])
  const [criando, setCriando] = useState(false)
  const [nome, setNome] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [erroNome, setErroNome] = useState('')
  const [aviso, setAviso] = useState('')
  const avisoRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    let ativo = true
    minhasPlaylists()
      .then((lista) => {
        if (!ativo) return
        setPlaylists(lista)
        setCriando(lista.length === 0)
        setSituacao('ok')
      })
      .catch((e: unknown) => {
        if (!ativo) return
        setErro(mensagemDe(e))
        setSituacao('erro')
      })
    return () => {
      ativo = false
    }
  }, [])

  /** Depois de um sucesso o botão focado some ou perde o sentido: o foco vai para o aviso. */
  function focarAviso() {
    requestAnimationFrame(() => avisoRef.current?.focus())
  }

  function contar(id: number) {
    setPlaylists((atuais) => atuais.map((p) => (p.id === id ? { ...p, totalMusicas: p.totalMusicas + 1 } : p)))
  }

  async function adicionarA(id: number, nomePlaylist: string) {
    if (ocupado) return
    setOcupado(true)
    setErro('')
    setAviso('')
    try {
      await adicionarMusica(id, musicaId)
      contar(id)
      setAviso(`Adicionada a ${nomePlaylist}.`)
      focarAviso()
    } catch (e) {
      setErro(mensagemDe(e))
    } finally {
      setOcupado(false)
    }
  }

  async function criarEAdicionar(e: FormEvent) {
    e.preventDefault()
    if (ocupado) return
    const limpo = nome.trim()
    if (!limpo) {
      setErroNome('Dê um nome à playlist.')
      return
    }
    setOcupado(true)
    setErroNome('')
    setErro('')
    setAviso('')
    let nova
    try {
      nova = await criarPlaylist({ nome: limpo })
    } catch (err) {
      setErro(mensagemDe(err))
      setOcupado(false)
      return
    }
    // A playlist já existe: se a adição falhar, ela fica na lista para tentar de novo sem duplicar.
    setPlaylists((atuais) => [
      ...atuais,
      { id: nova.id, nome: nova.nome, publica: nova.publica, donoUsername: nova.dono.username, totalMusicas: 0 },
    ])
    setCriando(false)
    setNome('')
    try {
      await adicionarMusica(nova.id, musicaId)
      contar(nova.id)
      setAviso(`Adicionada a ${nova.nome}.`)
      focarAviso()
    } catch (err) {
      setErro(mensagemDe(err))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className={estilos.corpo}>
      <h2 id="titulo-dialogo-playlist" className={estilos.titulo}>
        Adicionar à playlist
      </h2>

      {situacao === 'carregando' && (
        <p className={estilos.nota} role="status">
          Carregando…
        </p>
      )}

      {situacao === 'ok' && (
        <>
          {playlists.length > 0 && (
            <ul className={estilos.lista}>
              {playlists.map((p) => (
                <li key={p.id}>
                  <button type="button" className={estilos.item} aria-disabled={ocupado} onClick={() => adicionarA(p.id, p.nome)}>
                    <span className={estilos.nome}>{p.nome}</span>
                    <span className={estilos.meta}>
                      {p.publica ? 'Pública' : 'Privada'} · {p.totalMusicas} {p.totalMusicas === 1 ? 'música' : 'músicas'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {criando ? (
            <form className={estilos.nova} onSubmit={criarEAdicionar} noValidate>
              <Campo
                rotulo="Nome da nova playlist"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                erro={erroNome}
                maxLength={80}
                autoComplete="off"
              />
              <button type="submit" className={estilos.primario} aria-disabled={ocupado}>
                Criar e adicionar
              </button>
            </form>
          ) : (
            <button type="button" className={estilos.secundario} onClick={() => setCriando(true)}>
              Nova playlist
            </button>
          )}
        </>
      )}

      <p ref={avisoRef} tabIndex={-1} className={estilos.aviso} role="status">
        {aviso}
      </p>
      {erro && (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      )}

      <button type="button" className={estilos.fechar} onClick={fechar}>
        Fechar
      </button>
    </div>
  )
}
