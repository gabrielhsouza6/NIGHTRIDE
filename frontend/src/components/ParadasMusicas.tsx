import { AudioLines, Pause, Play } from 'lucide-react'
import { useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { urlCapa } from '../api/musicas'
import type { MusicaResumo } from '../api/tipos'
import { usePlayer } from '../player/PlayerContext'
import { usePulso } from '../player/ritmo'
import BotaoFavorito from './BotaoFavorito'
import estilos from './ParadasMusicas.module.css'

type Props = {
  musicas: MusicaResumo[]
  /** valor do gênero → rótulo */
  rotulos?: Record<string, string>
}

/** Só as primeiras paradas entram em sequência; as outras chegam juntas, sem fazer esperar. */
const PARADAS_EM_SEQUENCIA = 12

function formatarDuracao(segundos: number): string {
  const total = Math.round(segundos)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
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

function Parada({ musica, lista, ordem, genero }: { musica: MusicaResumo; lista: MusicaResumo[]; ordem: number; genero: string }) {
  const { atual, estado, tocar, alternar } = usePlayer()
  const [capaFalhou, setCapaFalhou] = useState(false)
  const ref = useRef<HTMLLIElement>(null)
  const ehAtual = atual?.id === musica.id
  const tocando = ehAtual && estado === 'tocando'
  usePulso(ref, tocando)
  const url = urlCapa(musica)

  return (
    <li
      ref={ref}
      className={ehAtual ? `${estilos.parada} ${estilos.atual}` : estilos.parada}
      aria-current={ehAtual ? 'true' : undefined}
      style={{ '--ordem': Math.min(ordem, PARADAS_EM_SEQUENCIA) } as CSSProperties}
    >
      {url && !capaFalhou ? (
        <img className={estilos.capa} src={url} alt="" width={56} height={56} loading="lazy" onError={() => setCapaFalhou(true)} />
      ) : (
        <span className={estilos.capa} aria-hidden="true">
          {iniciais(musica.titulo)}
        </span>
      )}
      <div className={estilos.textos}>
        <p className={estilos.titulo}>
          {tocando && <AudioLines className={estilos.equalizador} size={18} aria-hidden="true" />}
          <Link to={`/musica/${musica.id}`} className={estilos.link}>
            {musica.titulo}
          </Link>
        </p>
        <p className={estilos.meta}>
          <span className={estilos.artista}>{musica.artista}</span>
          <span className={estilos.genero}>{genero}</span>
        </p>
      </div>
      {musica.duracaoSegundos !== null && (
        <span className={`${estilos.duracao} numeros`}>{formatarDuracao(musica.duracaoSegundos)}</span>
      )}
      <div className={estilos.acoes}>
        {musica.favorita !== null && <BotaoFavorito musicaId={musica.id} favorita={musica.favorita} titulo={musica.titulo} />}
        <button
          type="button"
          className={estilos.tocar}
          onClick={() => (ehAtual ? alternar() : tocar(musica, lista))}
          aria-label={tocando ? `Pausar ${musica.titulo}` : `Tocar ${musica.titulo}`}
        >
          {tocando ? <Pause size={20} fill="currentColor" aria-hidden="true" /> : <Play size={20} fill="currentColor" aria-hidden="true" />}
        </button>
      </div>
    </li>
  )
}

/**
 * Resultados da busca como paradas do mapa da linha: um traço, um círculo por música.
 * A música tocando é a parada preenchida, que pisca na batida. A lista inteira é a fila de quem toca.
 */
export default function ParadasMusicas({ musicas, rotulos }: Props) {
  return (
    <ol className={estilos.linha}>
      {musicas.map((m, i) => (
        <Parada key={m.id} musica={m} lista={musicas} ordem={i} genero={rotulos?.[m.genero] ?? m.genero} />
      ))}
    </ol>
  )
}
