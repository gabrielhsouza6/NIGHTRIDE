import { useState, type CSSProperties } from 'react'
import { urlCapa } from '../../api/musicas'
import type { MusicaResumo } from '../../api/tipos'
import { iniciais } from '../../components/iniciais'
import estilos from './ParadasJanela.module.css'

const SEGUINTES = 4

type Props = {
  /** A fila toda; a lista mostra só a parada anterior, a atual e as próximas. */
  musicas: MusicaResumo[]
  indice: number
  /** Tocando (ou carregando): a parada atual oferece pausar; fora disso, tocar. */
  tocando: boolean
  aoIrPara: (indice: number) => void
  aoAlternar: () => void
}

function formatarDuracao(segundos: number): string {
  const total = Math.round(segundos)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Capa de 40px da parada; sem imagem (ou se ela falhar), um quadrado com as iniciais, como no cartão da música. */
function MiniCapa({ musica }: { musica: MusicaResumo }) {
  const url = urlCapa(musica)
  const [falhou, setFalhou] = useState(false)
  if (!url || falhou) {
    return (
      <span className={estilos.mini} aria-hidden="true">
        <span className={estilos.iniciais}>{iniciais(musica.titulo)}</span>
      </span>
    )
  }
  return <img className={estilos.mini} src={url} alt="" width={40} height={40} onError={() => setFalhou(true)} />
}

/**
 * A rota na janela: a linha âmbar à esquerda e uma parada por música (a anterior, a atual e até quatro seguintes).
 * Cada parada é um botão que ocupa a linha inteira: a atual alterna tocar e pausar; as outras pulam para ela.
 */
export default function ParadasJanela({ musicas, indice, tocando, aoIrPara, aoAlternar }: Props) {
  const primeira = Math.max(0, indice - 1)
  const mostradas = musicas.slice(primeira, indice + 1 + SEGUINTES)

  return (
    <ol className={estilos.linha}>
      {mostradas.map((m, i) => {
        const posicao = primeira + i
        const atual = posicao === indice
        const nome = atual && tocando ? `Pausar ${m.titulo}` : `Tocar ${m.titulo}`
        return (
          <li key={posicao} className={atual ? `${estilos.parada} ${estilos.atual}` : estilos.parada} style={{ '--i': i } as CSSProperties}>
            <button
              type="button"
              className={estilos.botao}
              aria-label={nome}
              aria-current={atual ? 'true' : undefined}
              onClick={() => (atual ? aoAlternar() : aoIrPara(posicao))}
            >
              <MiniCapa key={m.id} musica={m} />
              <span className={estilos.texto}>
                <span className={estilos.nome}>{m.titulo}</span>
                <span className={estilos.artista}>{atual ? `${m.artista} · ${tocando ? 'tocando' : 'pausada'}` : m.artista}</span>
              </span>
              {m.duracaoSegundos !== null && <span className={estilos.duracao}>{formatarDuracao(m.duracaoSegundos)}</span>}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
