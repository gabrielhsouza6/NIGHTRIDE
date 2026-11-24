import { useEffect, useRef } from 'react'
import { assinarQuadro, estaTocando, movimentoReduzido, ritmoAtual } from '../player/ritmo'
import { avancar, desenhar } from './cidade'

const DPR_MAXIMO = 1.5

/**
 * A cidade passando do lado de fora. Existe uma só por tela (dentro da Janela): ela é quem avança a viagem.
 * Com movimento reduzido, desenha um quadro parado e só redesenha ao mudar de tamanho.
 */
export default function Paisagem({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    let largura = 0
    let altura = 0

    function medir() {
      if (!canvas || !ctx) return
      const caixa = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO)
      largura = caixa.width
      altura = caixa.height
      canvas.width = Math.max(1, Math.round(largura * dpr))
      canvas.height = Math.max(1, Math.round(altura * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      desenhar(ctx, largura, altura, ritmoAtual())
    }

    medir()
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    observador?.observe(canvas)

    const sair = movimentoReduzido()
      ? () => {}
      : assinarQuadro((ritmo, dt) => {
          const movendo = avancar(ritmo, dt, estaTocando())
          if (largura > 0 && altura > 0) desenhar(ctx, largura, altura, ritmo)
          return movendo
        })

    return () => {
      sair()
      observador?.disconnect()
    }
  }, [])

  return <canvas ref={ref} className={className} aria-hidden="true" />
}
