import { describe, expect, it } from 'vitest'
import { lerLrc, palavraNaPosicao, versoNaPosicao } from './lrc'

describe('lerLrc', () => {
  it('lê tempos, ignora metadados e ordena', () => {
    const versos = lerLrc('[ar:Clara]\n[ti:Maré]\n[00:12.50] segundo\n[00:01.00] primeiro\nsem tempo')
    expect(versos).toMatchObject([
      { tempo: 1, texto: 'primeiro' },
      { tempo: 12.5, texto: 'segundo' },
    ])
  })

  it('repete o verso de uma linha com vários tempos', () => {
    expect(lerLrc('[00:10.00][01:05.20] refrão').map((v) => v.tempo)).toEqual([10, 65.2])
  })

  it('aceita minutos longos e milésimos, e guarda pausas como texto vazio', () => {
    expect(lerLrc('[100:02.345] fim\r\n[00:03.00]')).toMatchObject([
      { tempo: 3, texto: '' },
      { tempo: 6002.345, texto: 'fim' },
    ])
  })
})

describe('lerLrc: palavras e refrão', () => {
  it('lê as marcas de palavra e tira do texto', () => {
    const verso = lerLrc('[00:12.40] <00:12.40>até <00:12.95>a <00:13.10>sua <00:14.80>')[0]
    expect(verso.texto).toBe('até a sua')
    expect(verso.palavras.map((p) => [p.tempo, p.fim])).toEqual([
      [12.4, 12.95],
      [12.95, 13.1],
      [13.1, 14.8],
    ])
  })

  it('estima pelo tamanho das palavras', () => {
    const [a, b] = lerLrc('[00:00.00] ab abcd\n[00:10.00] x')[0].palavras
    expect(a.tempo).toBeCloseTo(0)
    expect(a.fim).toBeCloseTo(0.45)
    expect(b.tempo).toBeCloseTo(0.45)
    expect(b.fim).toBeCloseTo(1.2)
  })

  it('limita a 0,9 do intervalo', () => {
    const palavras = lerLrc('[00:00.00] a b c d\n[00:02.00] x')[0].palavras
    expect(palavras[3].fim).toBeCloseTo(1.8)
  })

  it('último verso usa só o limite por palavra', () => {
    const palavras = lerLrc('[00:05.00] um dois')[0].palavras
    expect(palavras[1].fim).toBeCloseTo(6.2)
  })

  it('marca malformada some e cai na estimativa', () => {
    const verso = lerLrc('[00:01.00] <1:2x>oi tchau\n[00:03.00] x')[0]
    expect(verso.texto).toBe('oi tchau')
    expect(verso.palavras).toHaveLength(2)
    expect(verso.palavras[0].tempo).toBe(1)
  })

  it('linha com vários tempos e marcas: marcas só no primeiro', () => {
    const versos = lerLrc('[00:01.00][00:20.00] <00:01.00>la <00:01.50>la\n[00:30.00] fim')
    expect(versos[0].tempo).toBe(1)
    expect(versos[0].palavras[1].tempo).toBe(1.5)
    expect(versos[1].tempo).toBe(20)
    expect(versos[1].palavras[0].tempo).toBe(20)
    expect(versos[1].palavras[1].tempo).not.toBe(1.5)
  })

  it('última palavra com marcas e sem marca final termina em 0,6 s depois', () => {
    const verso = lerLrc('[00:00.00] <00:00.00>a <00:01.00>b <00:01.10>c\n[00:10.00] x')[0]
    expect(verso.palavras[2].fim).toBeCloseTo(1.7)
  })

  it('última palavra com marcas espalhadas ainda termina depois de começar e fica "agora"', () => {
    const verso = lerLrc('[00:00.00] <00:00.00>a <00:01.00>b <00:02.00>c\n[00:10.00] x')[0]
    expect(verso.palavras[2].fim).toBeCloseTo(2.6)
    const { indice, progresso } = palavraNaPosicao(verso, 2.3)
    expect(indice).toBe(2)
    expect(progresso).toBeGreaterThan(0)
    expect(progresso).toBeLessThan(1)
  })

  it('marca o refrão pelas repetições', () => {
    const versos = lerLrc('[00:00.00] Segue, segue\n[00:02.00] outro\n[00:04.00] segue, segue!\n[00:06.00]')
    expect(versos.map((v) => v.refrao)).toEqual([true, false, true, false])
    expect(versos[3].palavras).toEqual([])
  })
})

describe('palavraNaPosicao', () => {
  const verso = lerLrc('[00:00.00] <00:00.00>a <00:01.00>b <00:02.00>')[0]

  it('antes da primeira palavra não há palavra atual', () => {
    expect(palavraNaPosicao(verso, -0.5).indice).toBe(-1)
  })

  it('acha a palavra e o progresso dela', () => {
    expect(palavraNaPosicao(verso, 0.5)).toEqual({ indice: 0, progresso: 0.5 })
    expect(palavraNaPosicao(verso, 1)).toEqual({ indice: 1, progresso: 0 })
    expect(palavraNaPosicao(verso, 5)).toEqual({ indice: 1, progresso: 1 })
  })

  it('verso de pausa não tem palavra atual', () => {
    expect(palavraNaPosicao(lerLrc('[00:03.00]')[0], 4).indice).toBe(-1)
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

describe('lerLrc: palavra que começa com "<"', () => {
  it('lê "<3" como uma palavra, sem confundir com marca', () => {
    const verso = lerLrc('[00:01.00] <00:01.00>eu <00:01.50><3')[0]
    expect(verso.texto).toBe('eu <3')
    expect(verso.palavras.map((p) => [p.tempo, p.texto])).toEqual([
      [1, 'eu'],
      [1.5, '<3'],
    ])
  })
})
