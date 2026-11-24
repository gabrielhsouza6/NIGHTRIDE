import { describe, expect, it } from 'vitest'
import { atrasoVisual, energiaDb } from './ritmo'

describe('energiaDb', () => {
  it('leva dB a 0..1 na escala de -100 a -30 dB e trata silêncio (-Infinity) como zero', () => {
    const db = new Float32Array([-30, -65, -100, -Infinity, -10, -120])
    expect(energiaDb(db, [0, 1])).toBeCloseTo(1)
    expect(energiaDb(db, [1, 2])).toBeCloseTo(0.5)
    expect(energiaDb(db, [2, 4])).toBe(0)
    expect(energiaDb(db, [4, 6])).toBeCloseTo(0.5)
  })

  it('faixa fora do espectro vale zero', () => {
    expect(energiaDb(new Float32Array(4), [10, 20])).toBe(0)
  })
})

describe('atrasoVisual', () => {
  it('com saída rápida (fio) a luz é adiantada para o pico coincidir com o som', () => {
    expect(atrasoVisual(0.03)).toBeLessThan(0)
  })

  it('com saída lenta (Bluetooth) a luz espera o som chegar', () => {
    expect(atrasoVisual(0.2)).toBeCloseTo(0.135, 3)
  })
})
