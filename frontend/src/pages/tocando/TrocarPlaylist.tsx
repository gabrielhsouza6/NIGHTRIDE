import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { minhasPlaylists, obterPlaylist, playlistsFavoritas } from '../../api/playlists'
import type { PlaylistResumo } from '../../api/tipos'
import { usePlayer } from '../../player/PlayerContext'
import estilos from './Tocando.module.css'

type Lista =
  | { situacao: 'carregando' }
  | { situacao: 'erro' }
  | { situacao: 'ok'; playlists: PlaylistResumo[] }

function plural(n: number): string {
  return n === 1 ? '1 música' : `${n} músicas`
}

/**
 * Escolher outra playlist sem sair da janela: a fila passa a ser a playlist escolhida, do começo.
 * Oferece as suas e as favoritas (de outras pessoas) numa lista só.
 * Só para quem entrou (o tocando agora também abre sem conta, pela página pública da música).
 */
export default function TrocarPlaylist() {
  const { tocar } = usePlayer()
  const [lista, setLista] = useState<Lista>({ situacao: 'carregando' })
  const [escolhida, setEscolhida] = useState('')
  const [trocando, setTrocando] = useState(false)
  const [erroTroca, setErroTroca] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    Promise.all([minhasPlaylists(), playlistsFavoritas()])
      .then(([minhas, favoritas]) => ativo && setLista({ situacao: 'ok', playlists: [...minhas, ...favoritas] }))
      .catch(() => ativo && setLista({ situacao: 'erro' }))
    return () => {
      ativo = false
    }
  }, [])

  async function aoEnviar(e: FormEvent) {
    e.preventDefault()
    if (!escolhida || trocando) return
    setTrocando(true)
    setErroTroca(null)
    try {
      const playlist = await obterPlaylist(Number(escolhida))
      const musicas = playlist.itens.map((item) => item.musica)
      if (musicas.length === 0) setErroTroca('Esta playlist está vazia.')
      else tocar(musicas[0], musicas)
    } catch {
      setErroTroca('Não foi possível abrir esta playlist agora. Tente de novo.')
    } finally {
      setTrocando(false)
    }
  }

  let conteudo
  if (lista.situacao === 'carregando') {
    conteudo = (
      <p className={estilos.aviso} role="status">
        Carregando suas playlists…
      </p>
    )
  } else if (lista.situacao === 'erro') {
    conteudo = (
      <p className={estilos.aviso} role="alert">
        Não foi possível carregar suas playlists agora.
      </p>
    )
  } else if (lista.playlists.length === 0) {
    conteudo = (
      <p className={estilos.aviso}>
        Você ainda não tem playlists. <Link to="/playlists">Criar uma playlist</Link>
      </p>
    )
  } else {
    conteudo = (
      <form className={estilos.trocar} onSubmit={aoEnviar}>
        <label className={estilos.campo}>
          <span>Playlist</span>
          <select value={escolhida} onChange={(e) => setEscolhida(e.target.value)}>
            <option value="" disabled>
              Escolha uma playlist
            </option>
            {lista.playlists.map((p) => (
              <option key={p.id} value={p.id} disabled={p.totalMusicas === 0}>
                {p.nome} ({plural(p.totalMusicas)})
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={estilos.secundario} disabled={!escolhida} aria-busy={trocando}>
          {trocando ? 'Abrindo…' : 'Tocar playlist'}
        </button>
        {erroTroca && (
          <p className={estilos.aviso} role="alert">
            {erroTroca}
          </p>
        )}
      </form>
    )
  }

  return (
    <section className={estilos.cartao} aria-labelledby="titulo-trocar">
      <h2 id="titulo-trocar" className={estilos.tituloSecao}>
        Trocar de playlist
      </h2>
      {conteudo}
    </section>
  )
}
