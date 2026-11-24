import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { NOME_APP } from '../config'
import { comporQuadro, prepararCamadas, rasterizar, type Camadas } from '../cena/matriz'
import { assinarQuadro, movimentoReduzido } from '../player/ritmo'
import estilos from './Placa.module.css'

/** Duração da reescrita do letreiro, coluna a coluna. */
const VARREDURA_MS = 700
const DPR_MAXIMO = 2

/**
 * O letreiro de destino na frente do ônibus, com o nome do app: uma matriz de LEDs âmbar (os apagados à vista),
 * atrás de um vidro. Ao aparecer, e a cada `chave` nova (a música mudou), ele se reescreve da esquerda para a direita.
 * O brilho acompanha o pulso da música. Com movimento reduzido, fica aceso e parado.
 */
export default function Placa({ className, chave }: { className?: string; chave?: string | number | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const matriz = useMemo(() => rasterizar(NOME_APP), [])

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduzido = movimentoReduzido()
    const inicio = performance.now()
    let camadas: Camadas | null = null
    let pulso = 0
    let ultimoDesenho = ''

    function progresso(): number {
      return reduzido ? 1 : Math.min(1, (performance.now() - inicio) / VARREDURA_MS)
    }

    /** Desenha se algo mudou; devolve true enquanto a varredura não terminou (pede mais quadros). */
    function desenhar(forcar = false): boolean {
      const p = progresso()
      if (!camadas || !ctx) return p < 1
      const assinatura = `${Math.round(p * matriz.colunas)}:${pulso.toFixed(2)}`
      if (forcar || assinatura !== ultimoDesenho) {
        comporQuadro(ctx, camadas, p, pulso)
        ultimoDesenho = assinatura
      }
      return p < 1
    }

    function medir() {
      if (!canvas) return
      const caixa = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO)
      canvas.width = Math.max(1, Math.round(caixa.width * dpr))
      canvas.height = Math.max(1, Math.round(caixa.height * dpr))
      // Escondido (corredor no celular), não há o que desenhar.
      camadas = caixa.width > 0 ? prepararCamadas(matriz, canvas.width, canvas.height) : null
      desenhar(true)
    }

    medir()
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    observador?.observe(canvas)
    const sair = reduzido
      ? () => {}
      : assinarQuadro((ritmo) => {
          pulso = ritmo.pulso
          return desenhar()
        })
    return () => {
      sair()
      observador?.disconnect()
    }
  }, [matriz, chave])

  return (
    <p
      className={className ? `${estilos.placa} ${className}` : estilos.placa}
      title={NOME_APP}
      style={{ '--colunas': matriz.colunas, '--linhas': matriz.linhas } as CSSProperties}
    >
      <span className={estilos.oculto}>{NOME_APP}</span>
      <canvas ref={ref} className={estilos.matriz} aria-hidden="true" />
    </p>
  )
}
