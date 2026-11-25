import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { minhasPlaylists, playlistsFavoritas } from '../../api/playlists'
import type { PlaylistResumo } from '../../api/tipos'
import Carregando from '../../components/Carregando'
import DialogoNovaPlaylist from '../../components/DialogoNovaPlaylist'
import EstadoVazio from '../../components/EstadoVazio'
import ItemPlaylist, { ListaPlaylists } from '../../components/ItemPlaylist'
import { DE_PLAYLISTS } from '../../components/origemPlaylist'
import { totalMusicas } from '../../components/totalMusicas'
import { useTituloPagina } from '../../components/tituloPagina'
import estilosPagina from '../../components/Pagina.module.css'
import estilos from './Playlists.module.css'

type Situacao = 'carregando' | 'ok' | 'erro'

export default function Playlists() {
  useTituloPagina('Playlists')
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [playlists, setPlaylists] = useState<PlaylistResumo[]>([])
  const [mensagemCarga, setMensagemCarga] = useState('')
  const [situacaoFav, setSituacaoFav] = useState<Situacao>('carregando')
  const [favoritas, setFavoritas] = useState<PlaylistResumo[]>([])
  const [mensagemFav, setMensagemFav] = useState('')
  const [params, setParams] = useSearchParams()
  const [aberto, setAberto] = useState(() => params.get('nova') === '1')
  const botaoCriar = useRef<HTMLButtonElement>(null)

  function fechar() {
    setAberto(false)
    if (params.has('nova')) {
      const resto = new URLSearchParams(params)
      resto.delete('nova')
      setParams(resto, { replace: true })
    }
    botaoCriar.current?.focus()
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

  return (
    <main className={estilosPagina.pagina}>
      <div className={estilos.cabecalho}>
        <h1 className={estilosPagina.titulo}>Playlists</h1>
        <button
          ref={botaoCriar}
          type="button"
          className={estilos.criar}
          aria-haspopup="dialog"
          onClick={() => setAberto(true)}
        >
          <Plus size={18} aria-hidden="true" />
          Criar playlist
        </button>
      </div>

      <DialogoNovaPlaylist
        aberto={aberto}
        aoFechar={fechar}
        aoCriar={(nova) => setPlaylists((atuais) => [nova, ...atuais])}
      />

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
                state={DE_PLAYLISTS}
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
                  state={DE_PLAYLISTS}
                />
              ))}
            </ListaPlaylists>
          ))}
      </section>
    </main>
  )
}
