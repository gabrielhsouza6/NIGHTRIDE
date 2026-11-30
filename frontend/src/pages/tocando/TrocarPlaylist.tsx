import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { minhasPlaylists, obterPlaylist, playlistsFavoritas } from '../../api/playlists'
import type { PlaylistResumo } from '../../api/tipos'
import { usePlayer } from '../../player/PlayerContext'
import estilos from './Tocando.module.css'

type Lista =
  | { situacao: 'carregando' }
  | { situacao: 'erro' }
  | { situacao: 'ok'; minhas: PlaylistResumo[]; favoritas: PlaylistResumo[] }

function plural(n: number): string {
  return n === 1 ? '1 música' : `${n} músicas`
}

/**
 * Escolher outra playlist sem sair da janela: a fila passa a ser a playlist escolhida, do começo.
 * Duas listas: as suas e as favoritas de outras pessoas; cada playlist tem o seu "Tocar".
 * Só para quem entrou (o tocando agora também abre sem conta, pela página pública da música).
 */
export default function TrocarPlaylist() {
  const { tocar } = usePlayer()
  const [lista, setLista] = useState<Lista>({ situacao: 'carregando' })
  const [abrindo, setAbrindo] = useState<number | null>(null)
  const [erroTroca, setErroTroca] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    Promise.all([minhasPlaylists(), playlistsFavoritas()])
      .then(([minhas, favoritas]) => ativo && setLista({ situacao: 'ok', minhas, favoritas }))
      .catch(() => ativo && setLista({ situacao: 'erro' }))
    return () => {
      ativo = false
    }
  }, [])

  async function tocarPlaylist(id: number) {
    if (abrindo !== null) return
    setAbrindo(id)
    setErroTroca(null)
    try {
      const playlist = await obterPlaylist(id)
      const musicas = playlist.itens.map((item) => item.musica)
      if (musicas.length === 0) setErroTroca('Esta playlist está vazia.')
      else tocar(musicas[0], musicas)
    } catch {
      setErroTroca('Não foi possível abrir esta playlist agora. Tente de novo.')
    } finally {
      setAbrindo(null)
    }
  }

  function grupo(rotulo: string, playlists: PlaylistResumo[], deOutros: boolean, primeiro: number) {
    if (playlists.length === 0) return null
    return (
      <>
        <p className={estilos.grupo} id={`grupo-${primeiro}`}>
          {rotulo}
        </p>
        <ul className={estilos.playlists} aria-labelledby={`grupo-${primeiro}`}>
          {playlists.map((p, i) => {
            const vazia = p.totalMusicas === 0
            const detalhe = vazia ? 'Vazia' : plural(p.totalMusicas)
            const ocupada = abrindo === p.id
            return (
              <li key={p.id} className={estilos.playlist} style={{ '--i': primeiro + i } as CSSProperties}>
                <span className={estilos.playlistTexto}>
                  <span className={estilos.playlistNome}>{p.nome}</span>
                  <span className={estilos.playlistDetalhe}>{deOutros ? `de ${p.donoUsername} · ${detalhe}` : detalhe}</span>
                </span>
                <button
                  type="button"
                  className={estilos.tocarPlaylist}
                  aria-label={`Tocar ${p.nome}`}
                  aria-busy={ocupada}
                  disabled={vazia || (abrindo !== null && !ocupada)}
                  onClick={() => tocarPlaylist(p.id)}
                >
                  {ocupada ? 'Abrindo…' : 'Tocar'}
                </button>
              </li>
            )
          })}
        </ul>
      </>
    )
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
  } else if (lista.minhas.length + lista.favoritas.length === 0) {
    conteudo = (
      <p className={estilos.aviso}>
        Você ainda não tem playlists. <Link to="/playlists">Criar uma playlist</Link>
      </p>
    )
  } else {
    conteudo = (
      <>
        {grupo('Suas playlists', lista.minhas, false, 0)}
        {grupo('Favoritas de outras pessoas', lista.favoritas, true, lista.minhas.length)}
        {erroTroca && (
          <p className={estilos.aviso} role="alert">
            {erroTroca}
          </p>
        )}
      </>
    )
  }

  return (
    <div className={estilos.bloco}>
      {conteudo}
    </div>
  )
}
