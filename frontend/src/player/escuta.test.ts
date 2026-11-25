import { describe, expect, it } from 'vitest'
import { avancarEscuta, escutaCompleta, escutaNova, saltarEscuta } from './escuta'

describe('escuta', () => {
  it('avanços de 0,25 s somam', () => {
    let e = escutaNova()
    for (let i = 0; i <= 8; i++) e = avancarEscuta(e, i * 0.25)
    expect(e.ouvidos).toBeCloseTo(2)
    expect(e.ultima).toBe(2)
  })

  it('o primeiro avanço só marca a posição', () => {
    expect(avancarEscuta(escutaNova(), 50)).toEqual({ ouvidos: 0, ultima: 50 })
  })

  it('avanço maior que 2 s não soma, mas atualiza a última posição', () => {
    const e = avancarEscuta(avancarEscuta(escutaNova(), 1), 10)
    expect(e).toEqual({ ouvidos: 0, ultima: 10 })
  })

  it('avanço de exatamente 2 s soma', () => {
    expect(avancarEscuta(avancarEscuta(escutaNova(), 1), 3).ouvidos).toBe(2)
  })

  it('avanço negativo não soma', () => {
    const e = avancarEscuta(avancarEscuta(escutaNova(), 10), 5)
    expect(e).toEqual({ ouvidos: 0, ultima: 5 })
  })

  it('saltar faz o próximo avanço não somar', () => {
    let e = avancarEscuta(avancarEscuta(escutaNova(), 0), 1)
    e = saltarEscuta(e)
    expect(e).toEqual({ ouvidos: 1, ultima: null })
    e = avancarEscuta(e, 1.5)
    expect(e.ouvidos).toBe(1)
  })

  it('escutaCompleta: 90% da duração', () => {
    expect(escutaCompleta({ ouvidos: 162, ultima: 180 }, 180)).toBe(true)
    expect(escutaCompleta({ ouvidos: 161.9, ultima: 180 }, 180)).toBe(false)
    expect(escutaCompleta({ ouvidos: 10, ultima: 10 }, 0)).toBe(false)
  })
})
