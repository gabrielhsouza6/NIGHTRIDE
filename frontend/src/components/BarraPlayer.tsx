import { AudioLines, Fullscreen } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation } from 'react-router'
import { lugarDaRota, marcarSentido } from '../cena/lugares'
import { pedirTelaCheia } from '../cena/telaCheia'
import { usePlayer } from '../player/PlayerContext'
import { useAtalhoEspaco } from '../player/useAtalhoEspaco'
import { BotoesPlayer, ProgressoPlayer, TempoPlayer } from './ControlesPlayer'
import estilos from './BarraPlayer.module.css'

/** Velocidade da rolagem do letreiro: o tempo cresce com o trecho escondido, para a leitura ter o mesmo ritmo. */
const PIXELS_POR_SEGUNDO = 40

/**
 * Texto de uma linha que, quando não cabe, rola como letreiro: duas passadas a cada música e de novo ao passar
 * o mouse ou focar a barra (CSS). Com movimento reduzido, fica parado com reticências.
 */
function Letreiro({ texto, className }: { texto: string; className: string }) {
  const caixa = useRef<HTMLSpanElement>(null)
  const [escondido, setEscondido] = useState(0)

  useLayoutEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => setEscondido(Math.max(0, el.scrollWidth - el.clientWidth))
    medir()
    // Sem ResizeObserver (navegador antigo, jsdom), mede uma vez: o pior caso é rolar menos ou cortar com reticências.
    if (typeof ResizeObserver === 'undefined') return
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [texto])

  const estilo = escondido > 0
    ? ({
        '--desloc': `-${escondido}px`,
        '--dur-letreiro': `${(3 + escondido / PIXELS_POR_SEGUNDO).toFixed(2)}s`,
      } as CSSProperties)
    : undefined
  return (
    <span ref={caixa} className={className} data-transborda={escondido > 0 || undefined} style={estilo} title={texto}>
      <span className={estilos.trilha}>{texto}</span>
    </span>
  )
}

/**
 * A faixa do player, embaixo de todas as telas menos o tocando agora (lá os controles ficam na janela).
 * Só o que a tela não mostra: o trecho já percorrido (a linha âmbar na borda), tocar/pausar/pular, título e artista,
 * o tempo e o atalho para olhar pela janela. Capa e favoritar ficam na janela e nas páginas.
 */
export default function BarraPlayer() {
  const { atual, estado, mensagemErro, alternar } = usePlayer()
  const lugar = lugarDaRota(useLocation().pathname)
  useAtalhoEspaco(atual !== null, alternar)

  if (!atual) return null

  const tocando = estado === 'tocando'
  const erro = estado === 'erro'

  return (
    <section className={estilos.barra} role="group" aria-label="Player" data-estado={estado}>
      <ProgressoPlayer variante="linha" className={estilos.progresso} />
      <div className={estilos.interno}>
        <BotoesPlayer />
        {/* A chave refaz o bloco a cada música: a nova entra pela direita, como a paisagem na janela. */}
        <div key={atual.id} className={estilos.musica}>
          <p className={tocando ? `${estilos.titulo} ${estilos.tocando}` : estilos.titulo}>
            {tocando && <AudioLines className={estilos.equalizador} size={16} aria-hidden="true" />}
            <Letreiro texto={atual.titulo} className={estilos.tituloTexto} />
          </p>
          {erro && mensagemErro ? (
            <p className={estilos.erro} role="alert">
              {mensagemErro}
            </p>
          ) : (
            <p className={estilos.artista}>
              <Letreiro texto={atual.artista} className={estilos.artistaTexto} />
            </p>
          )}
        </div>
        <TempoPlayer className={estilos.tempo} />
        <Link
          to="/tocando"
          viewTransition
          className={estilos.janela}
          aria-label="Olhar pela janela"
          title="Olhar pela janela"
          onClick={() => {
            marcarSentido(lugar, 'janela')
            pedirTelaCheia()
          }}
        >
          <Fullscreen size={20} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
