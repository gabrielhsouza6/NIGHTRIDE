import { describe, expect, it } from 'vitest'
import { Compasso, DetectorDeAtaques, Envelope, type Ataque } from './batida'

const QUADRO = 1 / 60

/** Ruído determinístico de -0,5 a 0,5 dB, para o espectro "vivo" sem sorteio. */
function tremor(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453
  return x - Math.floor(x) - 0.5
}

/** Espectro de 512 faixas com o grave (faixas 1 a 4) no nível pedido, em dB. */
function espectro(graveDb: number, quadro: number): Float32Array {
  const f = new Float32Array(512).fill(-90)
  for (let k = 1; k < 5; k++) f[k] = graveDb + tremor(quadro * 7 + k)
  return f
}

/** Simula `segundos` de música e devolve os ataques. `bumbo(t)` diz o nível do grave em cada instante. */
function simular(segundos: number, bumbo: (t: number) => number): Ataque[] {
  const detector = new DetectorDeAtaques()
  const ataques: Ataque[] = []
  for (let i = 0; i * QUADRO < segundos; i++) {
    const t = i * QUADRO
    const a = detector.analisar(espectro(bumbo(t), i), t)?.ataque
    if (a) ataques.push(a)
  }
  return ataques
}

/** Grave a -40 dB, com um bumbo de 80 ms a -18 dB em cada batida. */
function bumbosEm(batidas: number[]) {
  return (t: number) => (batidas.some((b) => t >= b && t < b + 0.08) ? -18 : -40)
}

describe('DetectorDeAtaques', () => {
  it('silêncio e grave constante não geram ataques', () => {
    expect(simular(3, () => -Infinity)).toEqual([])
    const constante = simular(3, () => -40)
    // O primeiro quadro com som pode contar como início da música; depois, nada.
    expect(constante.filter((a) => a.t > 0.1)).toEqual([])
  })

  it('acha cada bumbo, logo depois de ele começar', () => {
    const batidas = [1, 1.5, 2, 2.5, 3, 3.5]
    const ataques = simular(4, bumbosEm(batidas)).filter((a) => a.t > 0.5)
    expect(ataques).toHaveLength(batidas.length)
    ataques.forEach((a, i) => {
      expect(a.t - batidas[i]).toBeGreaterThanOrEqual(0)
      expect(a.t - batidas[i]).toBeLessThan(0.04)
      expect(a.forca).toBeGreaterThanOrEqual(0.6)
      expect(a.forca).toBeLessThanOrEqual(1)
    })
  })

  it('dois golpes a menos de 0,2 s contam como um', () => {
    expect(simular(2, bumbosEm([1, 1.1])).filter((a) => a.t > 0.5)).toHaveLength(1)
  })

  it('grave abaixo do portão (ruído baixo) não conta', () => {
    expect(simular(3, (t) => (t % 0.5 < 0.08 ? -70 : -85)).filter((a) => a.t > 0.1)).toEqual([])
  })
})

/**
 * Fluxo do grave a 60 passos por segundo: um pico em cada batida (`periodo`), mais picos fracos de baixo sincopado
 * entre elas (`sincopas`, em frações do período), sobre ruído. `faltando`: índices de batidas sem bumbo.
 */
function alimentar(
  compasso: Compasso,
  {
    periodo,
    segundos,
    inicio = 0,
    sincopas = [],
    faltando = [],
  }: { periodo: number; segundos: number; inicio?: number; sincopas?: number[]; faltando?: number[] },
): void {
  for (let i = 0; i * QUADRO < segundos; i++) {
    const t = inicio + i * QUADRO
    let fluxo = 2 + (tremor(i) + 0.5) * 2
    const fase = (t - inicio) / periodo
    const batida = Math.round(fase)
    if (Math.abs(t - inicio - batida * periodo) < QUADRO / 2 && !faltando.includes(batida)) fluxo += 30
    for (const s of sincopas) {
      const alvo = Math.floor(fase) + s
      if (Math.abs(t - inicio - alvo * periodo) < QUADRO / 2) fluxo += 12
    }
    compasso.registrarFluxo(t, fluxo)
  }
}

describe('Compasso', () => {
  it('trava no andamento de bumbos regulares e prevê a próxima batida', () => {
    const compasso = new Compasso()
    alimentar(compasso, { periodo: 0.5, segundos: 8, inicio: 10 })
    expect(compasso.travado()).toBe(true)
    expect(compasso.periodo).toBeCloseTo(0.5, 1)
    expect(Math.abs(compasso.proxima(18.01) - 18.5)).toBeLessThan(0.03)
  })

  it('baixo sincopado entre as batidas não muda o andamento', () => {
    const compasso = new Compasso()
    alimentar(compasso, { periodo: 0.5, segundos: 8, sincopas: [0.75] })
    expect(compasso.travado()).toBe(true)
    expect(compasso.periodo).toBeCloseTo(0.5, 1)
  })

  it('um bumbo que falta não tira a grade do lugar', () => {
    const compasso = new Compasso()
    alimentar(compasso, { periodo: 0.5, segundos: 8, faltando: [12, 14] })
    expect(compasso.travado()).toBe(true)
    expect(Math.abs(compasso.proxima(8.01) - 8.5)).toBeLessThan(0.03)
  })

  it('fluxo sem padrão não trava', () => {
    const compasso = new Compasso()
    for (let i = 0; i * QUADRO < 8; i++) compasso.registrarFluxo(i * QUADRO, (tremor(i * 3) + 0.5) * 20)
    expect(compasso.travado()).toBe(false)
  })

  it('solta quando o grave para', () => {
    const compasso = new Compasso()
    alimentar(compasso, { periodo: 0.5, segundos: 8 })
    expect(compasso.travado()).toBe(true)
    for (let i = 1; i * QUADRO < 7; i++) compasso.registrarFluxo(8 + i * QUADRO, 0)
    expect(compasso.travado()).toBe(false)
  })

  it('a força das batidas previstas vem dos ataques que caem nelas', () => {
    const compasso = new Compasso()
    alimentar(compasso, { periodo: 0.5, segundos: 8 })
    const batida = compasso.proxima(8)
    compasso.registrarAtaque({ t: batida + 0.01, forca: 1 })
    expect(compasso.forca).toBeCloseTo(1)
    compasso.registrarAtaque({ t: batida + 0.25, forca: 0.6 })
    expect(compasso.forca).toBeCloseTo(1)
  })

  it('reiniciar esquece a grade', () => {
    const compasso = new Compasso()
    alimentar(compasso, { periodo: 0.5, segundos: 8 })
    compasso.reiniciar()
    expect(compasso.travado()).toBe(false)
  })
})

describe('Envelope', () => {
  function curva(forca: number, quadros: number): number[] {
    const e = new Envelope()
    e.disparar(forca)
    return Array.from({ length: quadros }, () => e.avancar(QUADRO))
  }

  it('começa apagado', () => {
    expect(new Envelope().avancar(QUADRO)).toBe(0)
  })

  it('sobe em poucos quadros até a força da batida, sem salto de 0 a 1', () => {
    const valores = curva(1, 6)
    expect(valores[0]).toBeLessThan(0.8)
    expect(Math.max(...valores)).toBeGreaterThan(0.93)
    expect(Math.max(...valores)).toBeLessThanOrEqual(1)
    const pico = valores.indexOf(Math.max(...valores))
    expect(pico).toBeGreaterThanOrEqual(1)
    expect(pico).toBeLessThanOrEqual(4)
  })

  it('batida fraca acende menos', () => {
    expect(Math.max(...curva(0.6, 6))).toBeLessThan(Math.max(...curva(1, 6)) * 0.7)
  })

  it('apaga devagar e de forma contínua', () => {
    const valores = curva(1, 90)
    for (let i = 5; i < valores.length; i++) {
      expect(valores[i]).toBeLessThanOrEqual(valores[i - 1])
      expect(valores[i - 1] - valores[i]).toBeLessThan(0.08)
    }
    expect(valores[Math.round(0.3 / QUADRO)]).toBeLessThan(0.4)
    expect(valores[89]).toBeLessThan(0.02)
  })
})
