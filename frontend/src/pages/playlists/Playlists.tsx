import { Plus } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { criarPlaylist, minhasPlaylists, playlistsFavoritas } from '../../api/playlists'
import type { PlaylistResumo } from '../../api/tipos'
import Campo from '../../components/Campo'
import Carregando from '../../components/Carregando'
import EstadoVazio from '../../components/EstadoVazio'
import ItemPlaylist, { ListaPlaylists } from '../../components/ItemPlaylist'
import { totalMusicas } from '../../components/totalMusicas'
import { useTituloPagina } from '../../components/tituloPagina'
import estilosPagina from '../../components/Pagina.module.css'
import estilos from './Playlists.module.css'

const ERRO_GERAL = 'Não foi possível concluir. Tente de novo.'

type Situacao = 'carregando' | 'ok' | 'erro'

function mensagemDe(e: unknown): string {
  if (e instanceof ErroApi && e.campos.nome) return e.campos.nome
  return e instanceof ErroApi && e.message ? e.message : ERRO_GERAL
}

export default function Playlists() {
  useTituloPagina('Playlists')
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [playlists, setPlaylists] = useState<PlaylistResumo[]>([])
  const [mensagemCarga, setMensagemCarga] = useState('')
  const [situacaoFav, setSituacaoFav] = useState<Situacao>('carregando')
  const [favoritas, setFavoritas] = useState<PlaylistResumo[]>([])
  const [mensagemFav, setMensagemFav] = useState('')
  const [nome, setNome] = useState('')
  const [erroNome, setErroNome] = useState('')
  const [erroCriar, setErroCriar] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [params, setParams] = useSearchParams()
  const [aberto, setAberto] = useState(() => params.get('nova') === '1')
  const botaoCriar = useRef<HTMLButtonElement>(null)

  function fechar() {
    setAberto(false)
    setNome('')
    setErroNome('')
    setErroCriar('')
    if (params.has('nova')) {
      const resto = new URLSearchParams(params)
      resto.delete('nova')
      setParams(resto, { replace: true })
    }
    botaoCriar.current?.focus()
  }

  function aoTeclar(e: KeyboardEvent) {
    if (e.key === 'Escape') fechar()
  }

  useEffect(() => {
    let ativo = true
    minhasPlaylists()
      .then((lista) => {
        if (!ativo) return
        setPlaylists(lista)
        setSituacao('ok')
      })
      .catch((e: unknown) => {
        if (!ativo) return
        setMensagemCarga(
          e instanceof ErroApi && e.message ? e.message : 'Não foi possível carregar suas playlists. Tente de novo.',
        )
        setSituacao('erro')
      })
    return () => {
      ativo = false
    }
  }, [])

  useEffect(() => {
    let ativo = true
    playlistsFavoritas()
      .then((lista) => {
        if (!ativo) return
        setFavoritas(lista)
        setSituacaoFav('ok')
      })
      .catch((e: unknown) => {
        if (!ativo) return
        setMensagemFav(
          e instanceof ErroApi && e.message ? e.message : 'Não foi possível carregar suas favoritas. Tente de novo.',
        )
        setSituacaoFav('erro')
      })
    return () => {
      ativo = false
    }
  }, [])

  async function criar(e: FormEvent) {
    e.preventDefault()
    if (ocupado) return
    const limpo = nome.trim()
    if (!limpo) {
      setErroNome('Dê um nome à playlist.')
      return
    }
    setErroNome('')
    setErroCriar('')
    setOcupado(true)
    try {
      const nova = await criarPlaylist({ nome: limpo })
      setPlaylists((atuais) => [
        {
          id: nova.id,
          nome: nova.nome,
          publica: nova.publica,
          donoUsername: nova.dono.username,
          totalMusicas: nova.itens.length,
        },
        ...atuais,
      ])
      fechar()
    } catch (err) {
      setErroCriar(mensagemDe(err))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <main className={estilosPagina.pagina}>
      <div className={estilos.cabecalho}>
        <h1 className={estilosPagina.titulo}>Playlists</h1>
        <button
          ref={botaoCriar}
          type="button"
          className={estilos.criar}
          aria-expanded={aberto}
          onClick={() => setAberto(true)}
        >
          <Plus size={18} aria-hidden="true" />
          Criar playlist
        </button>
      </div>

      {aberto && (
        <form className={estilos.nova} onSubmit={criar} onKeyDown={aoTeclar} noValidate>
          <Campo
            rotulo="Nome da playlist"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            erro={erroNome}
            maxLength={80}
            autoComplete="off"
            autoFocus
          />
          <div className={estilos.acoes}>
            <button type="submit" className={estilos.primario} aria-disabled={ocupado}>
              Criar
            </button>
            <button type="button" className={estilos.secundario} onClick={fechar}>
              Cancelar
            </button>
          </div>
          {erroCriar && (
            <p className={estilos.erroForm} role="alert">
              {erroCriar}
            </p>
          )}
        </form>
      )}

      {situacao === 'carregando' && <Carregando />}
      {situacao === 'erro' && (
        <p className={estilos.erro} role="alert">
          {mensagemCarga}
        </p>
      )}
      {situacao === 'ok' &&
        (playlists.length === 0 ? (
          <EstadoVazio texto="Você ainda não tem playlists." />
        ) : (
          <ListaPlaylists>
            {playlists.map((p) => (
              <ItemPlaylist
                key={p.id}
                para={`/playlist/${p.id}`}
                nome={p.nome}
                meta={`${p.publica ? 'Pública' : 'Privada'} · ${totalMusicas(p.totalMusicas)}`}
              />
            ))}
          </ListaPlaylists>
        ))}

      <section className={estilos.favoritas} aria-labelledby="titulo-favoritas">
        <h2 id="titulo-favoritas" className={estilos.secao}>
          Favoritas
        </h2>
        {situacaoFav === 'carregando' && <Carregando />}
        {situacaoFav === 'erro' && (
          <p className={estilos.erro} role="alert">
            {mensagemFav}
          </p>
        )}
        {situacaoFav === 'ok' &&
          (favoritas.length === 0 ? (
            <EstadoVazio
              texto="Você ainda não favoritou playlists."
              acao={
                <Link to="/buscar?aba=playlists" className={estilos.secundario}>
                  Buscar playlists
                </Link>
              }
            />
          ) : (
            <ListaPlaylists>
              {favoritas.map((p) => (
                <ItemPlaylist
                  key={p.id}
                  para={`/playlist/${p.id}`}
                  nome={p.nome}
                  meta={`de @${p.donoUsername} · ${totalMusicas(p.totalMusicas)}`}
                />
              ))}
            </ListaPlaylists>
          ))}
      </section>
    </main>
  )
}
