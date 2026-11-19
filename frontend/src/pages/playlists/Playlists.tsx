import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { criarPlaylist, minhasPlaylists } from '../../api/playlists'
import type { PlaylistResumo } from '../../api/tipos'
import Campo from '../../components/Campo'
import Carregando from '../../components/Carregando'
import EstadoVazio from '../../components/EstadoVazio'
import { useLetreiro } from '../../components/letreiroContexto'
import estilosPagina from '../../components/Pagina.module.css'
import estilos from './Playlists.module.css'

const ERRO_GERAL = 'Não foi possível concluir. Tente de novo.'

type Situacao = 'carregando' | 'ok' | 'erro'

function mensagemDe(e: unknown): string {
  if (e instanceof ErroApi && e.campos.nome) return e.campos.nome
  return e instanceof ErroApi && e.message ? e.message : ERRO_GERAL
}

export default function Playlists() {
  useLetreiro('PLAYLISTS', 'Suas playlists')
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [playlists, setPlaylists] = useState<PlaylistResumo[]>([])
  const [mensagemCarga, setMensagemCarga] = useState('')
  const [nome, setNome] = useState('')
  const [erroNome, setErroNome] = useState('')
  const [erroCriar, setErroCriar] = useState('')
  const [ocupado, setOcupado] = useState(false)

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
        { id: nova.id, nome: nova.nome, publica: nova.publica, donoUsername: nova.dono.username, totalMusicas: nova.itens.length },
        ...atuais,
      ])
      setNome('')
    } catch (err) {
      setErroCriar(mensagemDe(err))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <main className={estilosPagina.pagina}>
      <h1 className={estilosPagina.titulo}>Playlists</h1>

      <form className={estilos.nova} onSubmit={criar} noValidate>
        <Campo
          rotulo="Nome da playlist"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          erro={erroNome}
          maxLength={80}
          autoComplete="off"
        />
        <button type="submit" className={estilos.primario} aria-disabled={ocupado}>
          Criar playlist
        </button>
      </form>
      {erroCriar && (
        <p className={estilos.erro} role="alert">
          {erroCriar}
        </p>
      )}

      {situacao === 'carregando' && <Carregando />}
      {situacao === 'erro' && (
        <p className={estilos.erro} role="alert">
          {mensagemCarga}
        </p>
      )}
      {situacao === 'ok' &&
        (playlists.length === 0 ? (
          <EstadoVazio titulo="Nenhuma playlist ainda." texto="Dê um nome acima para criar a primeira." />
        ) : (
          <ul className={estilos.lista}>
            {playlists.map((p) => (
              <li key={p.id}>
                <Link to={`/playlist/${p.id}`} className={estilos.item}>
                  <span className={estilos.nomePlaylist}>{p.nome}</span>
                  <span className={estilos.metaItem}>
                    {p.publica ? 'Pública' : 'Privada'} · {p.totalMusicas} {p.totalMusicas === 1 ? 'música' : 'músicas'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ))}
    </main>
  )
}
