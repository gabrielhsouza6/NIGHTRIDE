import { describe, expect, it } from 'vitest'
import { alinharLetra, letraDasOuvidas, montarLrc, palavrasDoLrc, type PalavraOuvida } from './alinharLetra'

const o = (texto: string, inicio: number, fim = inicio + 0.3): PalavraOuvida => ({ texto, inicio, fim })

describe('alinharLetra', () => {
  it('casaIgnorandoAcentoPontuacaoEMaiusculas', () => {
    const r = alinharLetra('Segue, segue!', [o('segue', 10), o('segue', 10.5)])
    expect(r.versos).toEqual([
      [
        { texto: 'Segue,', inicio: 10, casou: true },
        { texto: 'segue!', inicio: 10.5, casou: true },
      ],
    ])
    expect(alinharLetra('Ônibus', [o('onibus', 3)]).versos[0][0]).toMatchObject({ inicio: 3, casou: true })
  })

  it('palavraAMaisNaLetraEstimaEntreVizinhas', () => {
    const [a, b, c] = alinharLetra('a b c', [o('a', 1), o('c', 3)]).versos[0]
    expect(a).toMatchObject({ inicio: 1, casou: true })
    expect(c).toMatchObject({ inicio: 3, casou: true })
    expect(b.casou).toBe(false)
    expect(b.inicio).toBeGreaterThan(1)
    expect(b.inicio).toBeLessThan(3)
  })

  it('palavraAMaisNoOuvidoEIgnorada', () => {
    const [a, c] = alinharLetra('a c', [o('a', 1), o('x', 2), o('c', 3)]).versos[0]
    expect(a.inicio).toBe(1)
    expect(c).toMatchObject({ inicio: 3, casou: true })
  })

  it('pontasEstimadasSemNegativo', () => {
    const [x, a] = alinharLetra('x a', [o('a', 0.1)]).versos[0]
    expect(x.inicio).toBeGreaterThanOrEqual(0)
    expect(x.casou).toBe(false)
    expect(a.inicio).toBe(0.1)
    const fim = alinharLetra('a y z', [o('a', 5)]).versos[0]
    expect(fim[1].inicio).toBeCloseTo(5.3)
    expect(fim[2].inicio).toBeCloseTo(5.6)
  })

  it('contaCasadasETotal', () => {
    const r = alinharLetra('um dois\n\n três quatro', [o('um', 1), o('tres', 2), o('quatro', 3)])
    expect(r.total).toBe(4)
    expect(r.casadas).toBe(3)
    expect(r.versos).toHaveLength(2)
  })

  it('semOuvidasTudoEstimado e letra vazia', () => {
    const r = alinharLetra('a b', [])
    expect(r.casadas).toBe(0)
    expect(r.versos[0].map((p) => p.inicio)).toEqual([0, 0.3])
    expect(alinharLetra('  \n ', [o('a', 1)])).toEqual({ versos: [], casadas: 0, total: 0 })
  })

  it('aguenta 600 palavras com 600 ouvidas', () => {
    const palavras = Array.from({ length: 600 }, (_, i) => `p${i % 50}`)
    const t0 = performance.now()
    const r = alinharLetra(palavras.join(' '), palavras.map((p, i) => o(p, i)))
    expect(r.casadas).toBe(600)
    expect(performance.now() - t0).toBeLessThan(1000)
  })
})

describe('montarLrc', () => {
  it('montarLrcFormato', () => {
    const lrc = montarLrc([
      [
        { texto: 'até', inicio: 12.4, casou: true },
        { texto: 'a', inicio: 12.95, casou: false },
      ],
      [{ texto: 'sua', inicio: 75.004, casou: true }],
    ])
    expect(lrc).toBe('[00:12.40] <00:12.40>até <00:12.95>a\n[01:15.00] <01:15.00>sua')
  })
})

describe('palavrasDoLrc', () => {
  it('palavrasDoLrcLeTemposGuardados', () => {
    const r = palavrasDoLrc('[00:12.40] <00:12.40>até <00:12.95>a <00:13.10>sua <00:14.80>')
    expect(r.map((p) => [p.texto, p.inicio])).toEqual([
      ['até', 12.4],
      ['a', 12.95],
      ['sua', 13.1],
    ])
    expect(r[0].fim).toBe(12.95)
  })
})

describe('letraDasOuvidas', () => {
  it('letraDasOuvidasQuebraNaPausa', () => {
    const texto = letraDasOuvidas([o('olá', 1, 1.4), o('mundo', 1.5, 2), o('de', 3.5, 3.8), o('novo', 3.9, 4.2)])
    expect(texto).toBe('olá mundo\nde novo')
  })
})

describe('espaços Unicode', () => {
  it('espacoSemQuebraSeparaPalavrasComoNoBackend', () => {
    const nbsp = String.fromCharCode(160)
    const r = alinharLetra(`olá${nbsp}mundo`, [o('olá', 1), o('mundo', 2)])
    expect(montarLrc(r.versos)).toBe('[00:01.00] <00:01.00>olá <00:02.00>mundo')
  })
})
