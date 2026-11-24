import { LoaderCircle, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { usePlayer } from '../player/PlayerContext'
import { usePulso } from '../player/ritmo'
import estilos from './ControlesPlayer.module.css'

const PASSO_BUSCA_SEGUNDOS = 5

function formatar(segundos: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(segundos) ? segundos : 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** Posição exibida: nunca passa da duração (o áudio pode relatar um pouco além no fim). */
function usePosicao() {
  const { posicao, duracao } = usePlayer()
  const exibida = Math.min(posicao, duracao > 0 ? duracao : posicao)
  return { exibida, duracao, fracao: duracao > 0 ? Math.min(1, exibida / duracao) : 0 }
}

/**
 * Anterior, tocar/pausar e próxima. O botão de tocar é a luz âmbar do player: o anel dele pisca na batida.
 * `tamanho`: "normal" na faixa de baixo, "grande" na janela do tocando agora.
 */
export function BotoesPlayer({ tamanho = 'normal' }: { tamanho?: 'normal' | 'grande' }) {
  const { atual, estado, alternar, proxima, anterior } = usePlayer()
  const play = useRef<HTMLButtonElement>(null)
  usePulso(play, atual !== null)
  const tocando = estado === 'tocando'
  const carregando = estado === 'carregando'
  // Enquanto carrega, o botão ainda leva a "pausar": a intenção é tocar.
  const mostraPausa = tocando || carregando
  const icone = tamanho === 'grande' ? 26 : 22

  return (
    <div className={tamanho === 'grande' ? `${estilos.botoes} ${estilos.grande}` : estilos.botoes}>
      <button type="button" className={`${estilos.botao} ${estilos.anterior}`} onClick={anterior} aria-label="Anterior">
        <SkipBack size={icone - 2} fill="currentColor" aria-hidden="true" />
      </button>
      <button
        ref={play}
        type="button"
        className={estilos.play}
        onClick={alternar}
        aria-label={mostraPausa ? 'Pausar' : 'Tocar'}
        aria-busy={carregando}
      >
        {/* A chave troca o ícone com um pequeno giro de escala: confirma o toque sem atrasar o estado. */}
        <span key={carregando ? 'c' : tocando ? 'p' : 't'} className={estilos.icone}>
          {carregando ? (
            <LoaderCircle className={estilos.girando} size={icone} aria-hidden="true" />
          ) : tocando ? (
            <Pause size={icone} fill="currentColor" aria-hidden="true" />
          ) : (
            <Play size={icone} fill="currentColor" aria-hidden="true" />
          )}
        </span>
      </button>
      <button type="button" className={estilos.botao} onClick={proxima} aria-label="Próxima">
        <SkipForward size={icone - 2} fill="currentColor" aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * A posição na música: o trecho já percorrido da linha, em âmbar. Área de toque de 44px em volta do traço.
 * `variante`: "linha" (só o traço, na borda de cima da faixa) ou "completa" (com os tempos dos lados, na janela).
 */
export function ProgressoPlayer({ variante, className }: { variante: 'linha' | 'completa'; className?: string }) {
  const { buscar } = usePlayer()
  const { exibida, duracao, fracao } = usePosicao()

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    buscar(exibida + (e.key === 'ArrowRight' ? PASSO_BUSCA_SEGUNDOS : -PASSO_BUSCA_SEGUNDOS))
  }

  const faixa = (
    <input
      type="range"
      className={estilos.faixa}
      style={{ '--fracao': `${fracao * 100}%` } as CSSProperties}
      min={0}
      max={Math.max(duracao, 1)}
      step={1}
      value={Math.min(exibida, Math.max(duracao, 1))}
      disabled={duracao <= 0}
      aria-label="Posição na música"
      aria-valuetext={`${formatar(exibida)} de ${formatar(duracao)}`}
      onChange={(e) => buscar(Number(e.target.value))}
      onKeyDown={aoTeclar}
    />
  )
  const classes = [estilos.progresso, variante === 'linha' ? estilos.linha : estilos.completa, className]
    .filter(Boolean)
    .join(' ')
  if (variante === 'linha') return <div className={classes}>{faixa}</div>
  return (
    <div className={classes}>
      <span className={`${estilos.tempo} numeros`}>{formatar(exibida)}</span>
      {faixa}
      <span className={`${estilos.tempo} numeros`}>{formatar(duracao)}</span>
    </div>
  )
}

/** "1:24 / 3:41", para quem quer o número sem passar o mouse na linha. */
export function TempoPlayer({ className }: { className?: string }) {
  const { exibida, duracao } = usePosicao()
  return (
    <span className={className ? `${estilos.tempoTexto} ${className} numeros` : `${estilos.tempoTexto} numeros`} aria-hidden="true">
      {formatar(exibida)} / {formatar(duracao)}
    </span>
  )
}
