import { describe, expect, it } from 'vitest'
import { lerLrc, versoNaPosicao } from './lrc'

describe('lerLrc', () => {
  it('lê tempos, ignora metadados e ordena', () => {
    const versos = lerLrc('[ar:Clara]\n[ti:Maré]\n[00:12.50] segundo\n[00:01.00] primeiro\nsem tempo')
    expect(versos).toEqual([
      { tempo: 1, texto: 'primeiro' },
      { tempo: 12.5, texto: 'segundo' },
    ])
  })

  it('repete o verso de uma linha com vários tempos', () => {
    expect(lerLrc('[00:10.00][01:05.20] refrão').map((v) => v.tempo)).toEqual([10, 65.2])
  })

  it('aceita minutos longos e milésimos, e guarda pausas como texto vazio', () => {
    expect(lerLrc('[100:02.345] fim\r\n[00:03.00]')).toEqual([
      { tempo: 3, texto: '' },
      { tempo: 6002.345, texto: 'fim' },
    ])
  })
})

describe('versoNaPosicao', () => {
  const versos = lerLrc('[00:01.00] a\n[00:05.00] b\n[00:09.00] c')

  it('antes do primeiro verso não há verso atual', () => {
    expect(versoNaPosicao(versos, 0.5)).toBe(-1)
  })

  it('acha o último verso que já começou', () => {
    expect(versoNaPosicao(versos, 1)).toBe(0)
    expect(versoNaPosicao(versos, 8.99)).toBe(1)
    expect(versoNaPosicao(versos, 300)).toBe(2)
  })
})
