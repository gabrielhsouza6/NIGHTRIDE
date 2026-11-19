import { Heart } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { desfavoritar, favoritar } from '../api/favoritos'
import { useFavorita } from '../favoritos/FavoritosContext'
import estilos from './BotaoFavorito.module.css'

type Props = {
  musicaId: number
  favorita: boolean
  /** Nome da música, para o leitor de tela dizer qual coração é. */
  titulo?: string
  aoMudar?: (favorita: boolean) => void
}

const MENSAGEM_ERRO = 'Não foi possível salvar. Tente de novo.'
const AVISO_MS = 4000

/** Otimista: o estado muda no clique; se a API recusar, volta e mostra o aviso por alguns segundos. */
export default function BotaoFavorito({ musicaId, favorita, titulo, aoMudar }: Props) {
  const [valor, definir] = useFavorita(musicaId, favorita)
  const ativa = valor ?? favorita
  const [erro, setErro] = useState(false)
  const enviando = useRef(false)

  useEffect(() => {
    if (!erro) return
    const id = setTimeout(() => setErro(false), AVISO_MS)
    return () => clearTimeout(id)
  }, [erro])

  // Rótulo constante: o estado vai em aria-pressed (WAI-ARIA APG).
  const rotulo = titulo ? `Favoritar ${titulo}` : 'Favoritar'

  async function alternar() {
    if (enviando.current) return
    enviando.current = true
    const nova = !ativa
    setErro(false)
    definir(nova)
    aoMudar?.(nova)
    try {
      await (nova ? favoritar(musicaId) : desfavoritar(musicaId))
    } catch {
      definir(!nova)
      aoMudar?.(!nova)
      setErro(true)
    } finally {
      enviando.current = false
    }
  }

  return (
    <span className={estilos.caixa}>
      <button
        type="button"
        className={estilos.botao}
        aria-pressed={ativa}
        aria-label={rotulo}
        title={ativa ? 'Remover das favoritas' : 'Favoritar'}
        onClick={alternar}
      >
        <Heart size={20} fill={ativa ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
      <span className={erro ? `${estilos.aviso} ${estilos.visivel}` : estilos.aviso} role="alert">
        {erro ? MENSAGEM_ERRO : ''}
      </span>
    </span>
  )
}
