import { AudioLines, LoaderCircle, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { urlCapa } from '../api/musicas'
import type { MusicaResumo } from '../api/tipos'
import { usePlayer } from '../player/PlayerContext'
import BotaoFavorito from './BotaoFavorito'
import estilos from './BarraPlayer.module.css'

const PASSO_BUSCA_SEGUNDOS = 5

function formatar(segundos: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(segundos) ? segundos : 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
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

function Capa({ musica }: { musica: MusicaResumo }) {
  const url = urlCapa(musica)
  const [falhou, setFalhou] = useState(false)
  if (!url || falhou) {
    return (
      <span className={estilos.capa} aria-hidden="true">
        <span className={estilos.iniciais}>{iniciais(musica.titulo)}</span>
      </span>
    )
  }
  return (
    <img
      className={estilos.capa}
      src={url}
      alt=""
      width={64}
      height={64}
      onError={() => setFalhou(true)}
    />
  )
}

/** Espaço só alterna quando o foco não está num campo que usa a tecla (texto, botão, link). */
function espacoLivre(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return true
  if (alvo.isContentEditable) return false
  const tag = alvo.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return false
  if (tag === 'INPUT') return (alvo as HTMLInputElement).type === 'range'
  return true
}

export default function BarraPlayer() {
  const { atual, estado, posicao, duracao, mensagemErro, alternar, proxima, anterior, buscar } = usePlayer()
  const temMusica = atual !== null

  useEffect(() => {
    if (!temMusica) return
    function aoTeclar(e: globalThis.KeyboardEvent) {
      if (e.code !== 'Space' || e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (!espacoLivre(e.target)) return
      e.preventDefault()
      alternar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [temMusica, alternar])

  if (!atual) return null

  const tocando = estado === 'tocando'
  const carregando = estado === 'carregando'
  const erro = estado === 'erro'
  // Enquanto carrega, o botão ainda leva a "pausar": a intenção é tocar.
  const mostraPausa = tocando || carregando
  const posicaoExibida = Math.min(posicao, duracao > 0 ? duracao : posicao)
  const fracao = duracao > 0 ? Math.min(1, posicaoExibida / duracao) : 0

  function aoTeclarNoProgresso(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const passo = e.key === 'ArrowRight' ? PASSO_BUSCA_SEGUNDOS : -PASSO_BUSCA_SEGUNDOS
    buscar(posicaoExibida + passo)
  }

  return (
    <section className={estilos.barra} role="group" aria-label="Player" data-estado={estado}>
      <div className={estilos.musica}>
        <Capa key={atual.id} musica={atual} />
        <div className={estilos.textos}>
          <p className={tocando ? `${estilos.titulo} ${estilos.tocando}` : estilos.titulo}>
            {tocando && <AudioLines className={estilos.equalizador} size={18} aria-hidden="true" />}
            <span className={estilos.tituloTexto}>{atual.titulo}</span>
          </p>
          {erro && mensagemErro ? (
            <p className={estilos.erro} role="alert">
              {mensagemErro}
            </p>
          ) : (
            <p className={estilos.artista}>{atual.artista}</p>
          )}
        </div>
        {atual.favorita !== null && <BotaoFavorito key={atual.id} musicaId={atual.id} favorita={atual.favorita} titulo={atual.titulo} />}
      </div>

      <div className={estilos.controles}>
        <button type="button" className={`${estilos.botao} ${estilos.secundario}`} onClick={anterior} aria-label="Anterior">
          <SkipBack size={22} fill="currentColor" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={estilos.play}
          onClick={alternar}
          aria-label={mostraPausa ? 'Pausar' : 'Tocar'}
          aria-busy={carregando}
        >
          {carregando ? (
            <LoaderCircle className={estilos.girando} size={26} aria-hidden="true" />
          ) : tocando ? (
            <Pause size={26} fill="currentColor" aria-hidden="true" />
          ) : (
            <Play size={26} fill="currentColor" aria-hidden="true" />
          )}
        </button>
        <button type="button" className={`${estilos.botao} ${estilos.secundario}`} onClick={proxima} aria-label="Próxima">
          <SkipForward size={22} fill="currentColor" aria-hidden="true" />
        </button>
      </div>

      <div className={estilos.progresso}>
        <span className={`${estilos.tempo} numeros`}>{formatar(posicaoExibida)}</span>
        <input
          type="range"
          className={estilos.faixa}
          style={{ '--fracao': `${fracao * 100}%` } as CSSProperties}
          min={0}
          max={Math.max(duracao, 1)}
          step={1}
          value={Math.min(posicaoExibida, Math.max(duracao, 1))}
          disabled={duracao <= 0}
          aria-label="Posição na música"
          aria-valuetext={`${formatar(posicaoExibida)} de ${formatar(duracao)}`}
          onChange={(e) => buscar(Number(e.target.value))}
          onKeyDown={aoTeclarNoProgresso}
        />
        <span className={`${estilos.tempo} numeros`}>{formatar(duracao)}</span>
      </div>
    </section>
  )
}
