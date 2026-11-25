import { useState, type PointerEvent } from 'react'
import type { ReproducoesDia } from '../../api/tipos'
import { diaMes } from './formato'
import estilos from './GraficoReproducoes.module.css'

function plural(n: number): string {
  return n === 1 ? '1 reprodução' : `${n.toLocaleString('pt-BR')} reproduções`
}

/** A linha ocupa de 6% a 94% da altura, para o traço de 2px não ser cortado no teto nem no chão. */
const TOPO = 6
const BASE = 94

/**
 * Reproduções por dia, em linha. O gráfico é só leitura rápida: os números exatos estão na lista
 * "Ver os números por dia", que não depende dele. Tudo que é texto fica em HTML (o SVG estica sem
 * deformar a escrita); o SVG desenha só a grade, a área e a linha.
 */
export default function GraficoReproducoes({ dias }: { dias: ReproducoesDia[] }) {
  const [foco, setFoco] = useState<number | null>(null)
  if (dias.length === 0) return null
  const total = dias.reduce((soma, d) => soma + d.total, 0)
  const maximo = Math.max(1, ...dias.map((d) => d.total))
  const indicePico = dias.reduce((melhor, d, i) => (d.total > dias[melhor].total ? i : melhor), 0)
  const ultimo = Math.max(1, dias.length - 1)

  const x = (i: number) => (i / ultimo) * 100
  const y = (v: number) => BASE - (v / maximo) * (BASE - TOPO)
  const pontos = dias.map((d, i) => `${x(i).toFixed(2)},${y(d.total).toFixed(2)}`)
  const linha = `M${pontos.join(' L')}`
  const area = `${linha} L100,${BASE} L0,${BASE} Z`

  const descricao =
    total === 0
      ? 'Reproduções nos últimos 30 dias: nenhuma'
      : `Reproduções nos últimos 30 dias: ${total.toLocaleString('pt-BR')} no total, pico de ${dias[indicePico].total.toLocaleString('pt-BR')} em ${diaMes(dias[indicePico].data)}`

  function aoMover(e: PointerEvent<HTMLDivElement>) {
    const caixa = e.currentTarget.getBoundingClientRect()
    if (caixa.width === 0) return
    const fracao = Math.min(1, Math.max(0, (e.clientX - caixa.left) / caixa.width))
    setFoco(Math.round(fracao * ultimo))
  }

  const ativo = foco === null ? null : dias[foco]

  return (
    <div className={estilos.grafico}>
      <div className={estilos.escala} aria-hidden="true">
        <span>{maximo.toLocaleString('pt-BR')}</span>
        <span>0</span>
      </div>
      <div className={estilos.coluna}>
        <div className={estilos.area} role="img" aria-label={descricao} onPointerMove={aoMover} onPointerLeave={() => setFoco(null)}>
          <svg className={estilos.svg} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {[TOPO, (TOPO + BASE) / 2, BASE].map((linhaY) => (
              <line key={linhaY} className={estilos.grade} x1="0" x2="100" y1={linhaY} y2={linhaY} />
            ))}
            <path className={estilos.preenchimento} d={area} />
            <path className={estilos.linha} d={linha} />
          </svg>
          {ativo && foco !== null && (
            <div className={estilos.foco} aria-hidden="true" style={{ left: `${x(foco)}%` }}>
              <span className={estilos.guia} />
              <span className={estilos.ponto} style={{ top: `${y(ativo.total)}%` }} />
              <span className={`${estilos.dica} ${foco > ultimo / 2 ? estilos.dicaEsquerda : ''}`}>
                {diaMes(ativo.data)}: {plural(ativo.total)}
              </span>
            </div>
          )}
        </div>
        <div className={estilos.datas} aria-hidden="true">
          <span>{diaMes(dias[0].data)}</span>
          <span>{diaMes(dias[Math.floor(ultimo / 2)].data)}</span>
          <span>{diaMes(dias[dias.length - 1].data)}</span>
        </div>
      </div>
    </div>
  )
}
