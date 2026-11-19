import { AudioLines, Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { urlCapa } from '../api/musicas'
import type { MusicaResumo } from '../api/tipos'
import { usePlayer } from '../player/PlayerContext'
import BotaoFavorito from './BotaoFavorito'
import estilos from './CartaoMusica.module.css'

type Props = {
  musica: MusicaResumo
  /** Fila usada ao tocar a partir deste cartão. */
  lista: MusicaResumo[]
  /** Rótulo do gênero (de /api/generos); sem ele aparece o valor cru. */
  generoRotulo?: string
}

function iniciais(titulo: string): string {
  const letras = titulo
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
  return letras.toUpperCase() || '?'
}

export default function CartaoMusica({ musica, lista, generoRotulo }: Props) {
  const { atual, estado, tocar, alternar } = usePlayer()
  const [capaFalhou, setCapaFalhou] = useState(false)
  const url = urlCapa(musica)
  const ehAtual = atual?.id === musica.id
  const tocando = ehAtual && estado === 'tocando'

  function aoTocar() {
    if (ehAtual) alternar()
    else tocar(musica, lista)
  }

  return (
    <article className={estilos.cartao}>
      <div className={estilos.capaCaixa}>
        {url && !capaFalhou ? (
          <img
            className={estilos.capa}
            src={url}
            alt=""
            width={240}
            height={240}
            loading="lazy"
            onError={() => setCapaFalhou(true)}
          />
        ) : (
          <span className={estilos.iniciais} aria-hidden="true">
            {iniciais(musica.titulo)}
          </span>
        )}
        <button
          type="button"
          className={estilos.tocar}
          onClick={aoTocar}
          aria-label={tocando ? `Pausar ${musica.titulo}` : `Tocar ${musica.titulo}`}
        >
          {tocando ? (
            <Pause size={22} fill="currentColor" aria-hidden="true" />
          ) : (
            <Play size={22} fill="currentColor" aria-hidden="true" />
          )}
        </button>
      </div>
      <div className={estilos.rodape}>
        <div className={estilos.textos}>
          <h3 className={ehAtual ? `${estilos.titulo} ${estilos.ativo}` : estilos.titulo}>
            {tocando && <AudioLines className={estilos.equalizador} size={18} aria-hidden="true" />}
            <Link to={`/musica/${musica.id}`} className={estilos.link}>
              {musica.titulo}
            </Link>
          </h3>
          <p className={estilos.artista}>{musica.artista}</p>
          <p className={estilos.genero}>{generoRotulo ?? musica.genero}</p>
        </div>
        {musica.favorita !== null && (
          <BotaoFavorito musicaId={musica.id} favorita={musica.favorita} titulo={musica.titulo} />
        )}
      </div>
    </article>
  )
}
