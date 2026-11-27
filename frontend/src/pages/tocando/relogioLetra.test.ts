import { describe, expect, it } from 'vitest'
import { criarRelogio } from './relogioLetra'

describe('criarRelogio', () => {
  it('extrapola enquanto toca', () => {
    const relogio = criarRelogio()
    relogio.sincronizar(10, 0, true)
    expect(relogio.agora(200, true)).toBeCloseTo(10.2)
  })

  it('parado não anda', () => {
    const relogio = criarRelogio()
    relogio.sincronizar(10, 0, false)
    expect(relogio.agora(5000, false)).toBe(10)
  })

  it('para de extrapolar depois de 0,5 s sem atualização', () => {
    const relogio = criarRelogio()
    relogio.sincronizar(10, 0, true)
    expect(relogio.agora(3000, true)).toBeCloseTo(10.5)
  })

  it('não volta por atraso pequeno do player', () => {
    const relogio = criarRelogio()
    relogio.sincronizar(10, 0, true)
    relogio.sincronizar(10.1, 200, true)
    expect(relogio.agora(200, true)).toBeCloseTo(10.2)
  })

  it('pulo para trás e para frente seguem a posição nova', () => {
    const relogio = criarRelogio()
    relogio.sincronizar(10, 0, true)
    relogio.sincronizar(3, 100, true)
    expect(relogio.agora(100, true)).toBe(3)
    relogio.sincronizar(40, 200, true)
    expect(relogio.agora(200, true)).toBe(40)
  })

  it('pausa e toca de novo depois de parada curta segue a posição, sem ficar adiantado', () => {
    const relogio = criarRelogio()
    relogio.sincronizar(10, 0, true)
    relogio.sincronizar(10.1, 100, false)
    relogio.sincronizar(10.1, 250, true)
    expect(relogio.agora(250, true)).toBeCloseTo(10.1)
  })

  it('borda de 0,25 s: atraso de exatamente 0,25 s mantém o extrapolado, 0,26 s segue a posição', () => {
    const igual = criarRelogio()
    igual.sincronizar(10, 0, true)
    igual.sincronizar(10.25, 500, true) // extrapolado 10.5, atraso 0.25
    expect(igual.agora(500, true)).toBeCloseTo(10.5)

    const maior = criarRelogio()
    maior.sincronizar(10, 0, true)
    maior.sincronizar(10.24, 500, true) // atraso 0.26
    expect(maior.agora(500, true)).toBeCloseTo(10.24)
  })

  it('ao parar de tocar congela no valor extrapolado, sem recuar', () => {
    const relogio = criarRelogio()
    relogio.sincronizar(10, 0, true)
    relogio.sincronizar(10.1, 200, false) // extrapolado 10.2, atraso 0.1
    expect(relogio.agora(5000, false)).toBeCloseTo(10.2)
  })

  it('ao parar de tocar com posição bem atrás (salto) segue a posição', () => {
    const relogio = criarRelogio()
    relogio.sincronizar(10, 0, true)
    relogio.sincronizar(3, 200, false)
    expect(relogio.agora(5000, false)).toBe(3)
  })
})
