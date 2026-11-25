import { ArrowLeft, Pencil, Play, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { apagarPlaylist, editarPlaylist, obterPlaylist, removerItem, reordenar } from '../../api/playlists'
import type { PlaylistDetalhe, PlaylistItemResponse } from '../../api/tipos'
import BotaoFavoritoPlaylist from '../../components/BotaoFavoritoPlaylist'
import Campo from '../../components/Campo'
import Carregando from '../../components/Carregando'
import EstadoVazio from '../../components/EstadoVazio'
import LinhaParadas from '../../components/LinhaParadas'
import type { OrigemPlaylist } from '../../components/origemPlaylist'
import { useTituloPagina } from '../../components/tituloPagina'
import estilosPagina from '../../components/Pagina.module.css'
import { usePlayer } from '../../player/PlayerContext'
import estilos from './Playlist.module.css'

const ERRO_ORDEM = 'Não foi possível mudar a ordem. Tente de novo.'
const ERRO_GERAL = 'Não foi possível concluir. Tente de novo.'

type Situacao =
  | { tipo: 'carregando' }
  | { tipo: 'ausente' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'ok'; playlist: PlaylistDetalhe }

function mensagemDe(e: unknown): string {
  if (e instanceof ErroApi && e.campos.nome) return e.campos.nome
  return e instanceof ErroApi && e.message ? e.message : ERRO_GERAL
}

export default function Playlist() {
  const { id: idParam } = useParams()
  const id = Number(idParam)
  const [situacao, setSituacao] = useState<Situacao>({ tipo: 'carregando' })
  useTituloPagina(situacao.tipo === 'ok' ? situacao.playlist.nome : 'Playlist')

  useEffect(() => {
    if (!Number.isInteger(id) || id <= 0) {
      setSituacao({ tipo: 'ausente' })
      return
    }
    let ativo = true
    setSituacao({ tipo: 'carregando' })
    obterPlaylist(id)
      .then((playlist) => {
        if (ativo) setSituacao({ tipo: 'ok', playlist })
      })
      .catch((e: unknown) => {
        if (!ativo) return
        if (e instanceof ErroApi && e.status === 404) setSituacao({ tipo: 'ausente' })
        else {
          setSituacao({
            tipo: 'erro',
            mensagem: e instanceof ErroApi && e.message ? e.message : 'Não foi possível abrir esta playlist. Tente de novo.',
          })
        }
      })
    return () => {
      ativo = false
    }
  }, [id])

  if (situacao.tipo === 'carregando') {
    return (
      <main className={estilosPagina.pagina}>
        <Voltar />
        <Carregando />
      </main>
    )
  }
  if (situacao.tipo === 'ausente') {
    return (
      <main className={estilosPagina.pagina}>
        <Voltar />
        <EstadoVazio
          titulo="Esta playlist não está disponível."
          texto="Ela pode ter sido apagada ou ser privada."
          acao={
            <Link to="/playlists" className={estilos.secundario}>
              Ver minhas playlists
            </Link>
          }
        />
      </main>
    )
  }
  if (situacao.tipo === 'erro') {
    return (
      <main className={estilosPagina.pagina}>
        <Voltar />
        <p className={estilos.erro} role="alert">
          {situacao.mensagem}
        </p>
      </main>
    )
  }
  return <Detalhe inicial={situacao.playlist} />
}

/** Para onde o botão de voltar leva, conforme de onde a playlist foi aberta. */
function destinoDoVoltar(pathname: string, state: unknown): { texto: string; historico: boolean; fallback: string } {
  if (pathname.startsWith('/buscar/')) {
    const deBusca = (state as { deBusca?: boolean } | null)?.deBusca === true
    return { texto: 'Voltar à busca', historico: deBusca, fallback: '/buscar' }
  }
  const de = (state as Partial<OrigemPlaylist> | null)?.de
  if (de === 'inicio') return { texto: 'Voltar ao início', historico: true, fallback: '/' }
  // Link direto ou recarregar: não há de onde voltar no histórico, então vai à lista de playlists.
  return { texto: 'Voltar às playlists', historico: de === 'playlists', fallback: '/playlists' }
}

/** No topo de todos os estados da página: volta à busca, às playlists ou ao início, no estado em que ficaram. */
function Voltar() {
  const navegar = useNavigate()
  const { pathname, state } = useLocation()
  const { texto, historico, fallback } = destinoDoVoltar(pathname, state)
  return (
    <button type="button" className={estilos.voltar} onClick={() => (historico ? navegar(-1) : navegar(fallback))}>
      <ArrowLeft size={18} aria-hidden="true" />
      {texto}
    </button>
  )
}

function Detalhe({ inicial }: { inicial: PlaylistDetalhe }) {
  const navegar = useNavigate()
  const { atual, tocar } = usePlayer()
  const [dados, setDados] = useState(inicial)
  const [itens, setItens] = useState(inicial.itens)
  const [editando, setEditando] = useState(false)
  const [nome, setNome] = useState(inicial.nome)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [erroOrdem, setErroOrdem] = useState('')
  const [aviso, setAviso] = useState('')
  const [erroFavorita, setErroFavorita] = useState('')
  const [ordenando, setOrdenando] = useState(false)
  const itensRef = useRef(inicial.itens)
  const confirmada = useRef(inicial.itens)
  const emVoo = useRef(false)
  const sujo = useRef(false)
  const avisoRef = useRef<HTMLParagraphElement>(null)
  const renomearRef = useRef<HTMLButtonElement>(null)
  const campoRef = useRef<HTMLDivElement>(null)

  const dono = dados.souDono
  const musicas = itens.map((i) => i.musica)

  useEffect(() => {
    if (editando) campoRef.current?.querySelector('input')?.focus()
  }, [editando])

  function tocarTudo() {
    if (musicas.length > 0) tocar(musicas[0], musicas)
  }

  function tocarDe(item: PlaylistItemResponse) {
    tocar(item.musica, musicas)
  }

  function aplicar(novos: PlaylistItemResponse[]) {
    itensRef.current = novos
    setItens(novos)
  }

  /** Uma gravação de ordem por vez; movimentos feitos durante o voo viram um único pedido com a ordem mais recente. */
  async function enviarOrdem() {
    emVoo.current = true
    setOrdenando(true)
    while (sujo.current) {
      sujo.current = false
      try {
        const resposta = await reordenar(
          dados.id,
          itensRef.current.map((i) => i.itemId),
        )
        confirmada.current = resposta.itens
        // Se houve movimento novo durante o voo, a tela segue a ordem local mais recente.
        if (!sujo.current) aplicar(resposta.itens)
      } catch {
        // Só desfaz se não há ordem mais nova esperando; senão ela é enviada e decide.
        if (!sujo.current) {
          aplicar(confirmada.current)
          setErroOrdem(ERRO_ORDEM)
        }
      }
    }
    emVoo.current = false
    setOrdenando(false)
  }

  function mover(de: number, para: number) {
    const atuais = itensRef.current
    if (ocupado || para < 0 || para >= atuais.length || de === para) return
    const novo = [...atuais]
    const [movido] = novo.splice(de, 1)
    novo.splice(para, 0, movido)
    aplicar(novo)
    setErroOrdem('')
    sujo.current = true
    if (!emVoo.current) void enviarOrdem()
  }

  async function remover(item: PlaylistItemResponse) {
    // A lista enviada ao servidor tem de bater com os itens dele: sem remover durante uma gravação de ordem.
    if (ocupado || emVoo.current) return
    setOcupado(true)
    setErro('')
    try {
      await removerItem(dados.id, item.itemId)
      confirmada.current = confirmada.current.filter((i) => i.itemId !== item.itemId)
      aplicar(itensRef.current.filter((i) => i.itemId !== item.itemId))
      setAviso(`${item.musica.titulo} saiu da playlist.`)
      requestAnimationFrame(() => avisoRef.current?.focus())
    } catch (e) {
      setErro(mensagemDe(e))
    } finally {
      setOcupado(false)
    }
  }

  async function salvar(novoNome: string, publica: boolean): Promise<boolean> {
    setOcupado(true)
    setErro('')
    try {
      const resposta = await editarPlaylist(dados.id, {
        nome: novoNome,
        ...(dados.descricao ? { descricao: dados.descricao } : {}),
        publica,
      })
      // A ordem e os itens ficam como estão na tela; só os dados da playlist mudam.
      setDados((d) => ({ ...d, nome: resposta.nome, descricao: resposta.descricao, publica: resposta.publica }))
      return true
    } catch (e) {
      setErro(mensagemDe(e))
      return false
    } finally {
      setOcupado(false)
    }
  }

  async function aoRenomear(e: FormEvent) {
    e.preventDefault()
    if (ocupado) return
    const limpo = nome.trim()
    if (!limpo) {
      setErro('Dê um nome à playlist.')
      return
    }
    if (await salvar(limpo, dados.publica)) {
      setEditando(false)
      requestAnimationFrame(() => renomearRef.current?.focus())
    }
  }

  async function alternarVisibilidade() {
    if (ocupado) return
    await salvar(dados.nome, !dados.publica)
  }

  async function apagar() {
    if (ocupado) return
    if (!window.confirm(`Apagar “${dados.nome}”? As músicas continuam no app.`)) return
    setOcupado(true)
    setErro('')
    try {
      await apagarPlaylist(dados.id)
      navegar('/playlists')
    } catch (e) {
      setErro(mensagemDe(e))
      setOcupado(false)
    }
  }

  return (
    <main className={estilosPagina.pagina}>
      <Voltar />
      <header className={estilos.topo}>
        {editando ? (
          <form className={estilos.formNome} onSubmit={aoRenomear} noValidate>
            <div ref={campoRef}>
              <Campo
                rotulo="Nome da playlist"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                maxLength={80}
                autoComplete="off"
              />
            </div>
            <div className={estilos.acoes}>
              <button type="submit" className={estilos.primario} aria-disabled={ocupado}>
                Salvar nome
              </button>
              <button
                type="button"
                className={estilos.secundario}
                onClick={() => {
                  setEditando(false)
                  setNome(dados.nome)
                  setErro('')
                  requestAnimationFrame(() => renomearRef.current?.focus())
                }}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <h1 className={`${estilosPagina.titulo} ${estilos.titulo}`}>{dados.nome}</h1>
        )}
        <p className={estilos.meta}>
          <span>
            por {dados.dono.nomeExibicao} (@{dados.dono.username})
          </span>
          <span className={estilos.selo}>{dados.publica ? 'Pública' : 'Privada'}</span>
          <span>
            {itens.length} {itens.length === 1 ? 'música' : 'músicas'}
          </span>
        </p>
        {dados.descricao && <p className={estilos.descricao}>{dados.descricao}</p>}

        <div className={estilos.acoes}>
          {itens.length > 0 && (
            <button type="button" className={estilos.primario} onClick={tocarTudo}>
              <Play size={20} fill="currentColor" aria-hidden="true" />
              Tocar
            </button>
          )}
          {dados.favorita !== null && <BotaoFavoritoPlaylist playlistId={dados.id} favorita={dados.favorita} aoAvisar={setErroFavorita} />}
          {dono && !editando && (
            <>
              <button ref={renomearRef} type="button" className={estilos.secundario} onClick={() => setEditando(true)}>
                <Pencil size={20} aria-hidden="true" />
                Renomear
              </button>
              <button type="button" className={estilos.secundario} aria-disabled={ocupado} onClick={alternarVisibilidade}>
                {dados.publica ? 'Tornar privada' : 'Tornar pública'}
              </button>
              <button type="button" className={estilos.perigo} aria-disabled={ocupado} onClick={apagar}>
                <Trash2 size={20} aria-hidden="true" />
                Apagar playlist
              </button>
            </>
          )}
        </div>
        {erroFavorita && (
          <p className={estilos.erroAcao} role="alert">
            {erroFavorita}
          </p>
        )}
      </header>

      {erro && (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      )}
      {erroOrdem && (
        <p className={estilos.erro} role="alert">
          {erroOrdem}
        </p>
      )}
      <p ref={avisoRef} tabIndex={-1} className={estilos.aviso} role="status">
        {aviso}
      </p>

      {itens.length === 0 ? (
        dono ? (
          <EstadoVazio
            texto="Playlist vazia. Use “Adicionar à playlist” em qualquer música."
            acao={
              <Link to="/buscar" className={estilos.secundario}>
                Buscar músicas
              </Link>
            }
          />
        ) : (
          <EstadoVazio texto="Esta playlist ainda não tem músicas." />
        )
      ) : (
        <LinhaParadas
          itens={itens}
          atualId={atual?.id ?? null}
          editavel={dono}
          bloquearRemover={ordenando}
          bloquearMover={ocupado}
          aoRemover={remover}
          aoMover={mover}
          aoTocar={tocarDe}
        />
      )}
    </main>
  )
}
