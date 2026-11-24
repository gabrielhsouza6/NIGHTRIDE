import { describe, expect, it } from 'vitest'
import { medirRitmo, RITMO_ZERO, type Ritmo } from './ritmo'

const QUADRO = 1 / 60

/** Espectro de 512 faixas com o grave (faixas 1 a 4) e o médio (5 a 63) nos níveis pedidos (0 a 255). */
function espectro(grave: number, medio = 0): Uint8Array {
  const f = new Uint8Array(512)
  for (let i = 1; i < 5; i++) f[i] = grave
  for (let i = 5; i < 64; i++) f[i] = medio
  return f
}

function repetir(freq: Uint8Array, vezes: number, inicio: Ritmo = RITMO_ZERO): Ritmo {
  let r = inicio
  for (let i = 0; i < vezes; i++) r = medirRitmo(freq, r, QUADRO)
  return r
}

describe('medirRitmo', () => {
  it('silêncio não pulsa', () => {
    const r = repetir(espectro(0), 120)
    expect(r).toEqual(RITMO_ZERO)
  })

  it('mede grave e médio como fração de 255', () => {
    const r = medirRitmo(espectro(255, 51), RITMO_ZERO, QUADRO)
    expect(r.grave).toBeCloseTo(1)
    expect(r.medio).toBeCloseTo(0.2)
  })

  it('um bumbo acima da média vira batida (pulso 1)', () => {
    const base = repetir(espectro(60), 180)
    expect(base.pulso).toBe(0)
    const batida = medirRitmo(espectro(200), base, QUADRO)
    expect(batida.pulso).toBe(1)
  })

  it('o pulso decai depois da batida e some', () => {
    const base = repetir(espectro(60), 180)
    const batida = medirRitmo(espectro(200), base, QUADRO)
    const depois = medirRitmo(espectro(60), batida, 0.16)
    expect(depois.pulso).toBeCloseTo(Math.exp(-1), 2)
    expect(repetir(espectro(60), 120, depois).pulso).toBe(0)
  })

  it('grave alto e constante não pisca sem parar: a média alcança o nível', () => {
    const r = repetir(espectro(200), 600)
    const seguinte = medirRitmo(espectro(200), r, QUADRO)
    expect(seguinte.pulso).toBe(0)
  })

  it('logo depois de uma batida, outra não é contada', () => {
    const base = repetir(espectro(60), 180)
    const batida = medirRitmo(espectro(200), base, QUADRO)
    const colada = medirRitmo(espectro(220), { ...batida, pulso: 0.9 }, QUADRO)
    expect(colada.pulso).toBeLessThan(0.9)
  })

  it('som fraco não pulsa mesmo acima da média', () => {
    const base = repetir(espectro(5), 180)
    expect(medirRitmo(espectro(40), base, QUADRO).pulso).toBe(0)
  })
})
