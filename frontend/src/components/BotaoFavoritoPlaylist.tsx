import { Heart } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { desfavoritarPlaylist, favoritarPlaylist } from '../api/playlists'
import estilos from './BotaoFavorito.module.css'

type Props = {
  playlistId: number
  favorita: boolean
  /** Recebe o aviso de erro (ou '' para limpar); quem usa o botão o mostra no fluxo da tela. */
  aoAvisar?: (mensagem: string) => void
}

const MENSAGEM_ERRO = 'Não foi possível salvar. Tente de novo.'
const AVISO_MS = 4000

/** Coração da playlist: otimista; se a API recusar, volta e avisa por alguns segundos. */
export default function BotaoFavoritoPlaylist({ playlistId, favorita, aoAvisar }: Props) {
  const [ativa, setAtiva] = useState(favorita)
  const [erro, setErro] = useState(false)
  const emVoo = useRef(false)

  useEffect(() => {
    aoAvisar?.(erro ? MENSAGEM_ERRO : '')
  }, [erro, aoAvisar])

  useEffect(() => {
    if (!erro) return
    const id = setTimeout(() => setErro(false), AVISO_MS)
    return () => clearTimeout(id)
  }, [erro])

  async function alternar() {
    if (emVoo.current) return
    emVoo.current = true
    const nova = !ativa
    setErro(false)
    setAtiva(nova)
    try {
      await (nova ? favoritarPlaylist(playlistId) : desfavoritarPlaylist(playlistId))
    } catch {
      setAtiva(!nova)
      setErro(true)
    } finally {
      emVoo.current = false
    }
  }

  return (
    <span className={estilos.caixa}>
      <button
        type="button"
        className={estilos.botao}
        aria-pressed={ativa}
        aria-label="Favoritar playlist"
        title={ativa ? 'Remover das favoritas' : 'Favoritar'}
        onClick={alternar}
      >
        <Heart size={20} fill={ativa ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
      {!aoAvisar && (
        <span className={erro ? `${estilos.aviso} ${estilos.visivel}` : estilos.aviso} role="alert">
          {erro ? MENSAGEM_ERRO : ''}
        </span>
      )}
    </span>
  )
}
