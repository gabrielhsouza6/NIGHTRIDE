import { describe, expect, it } from 'vitest'
import {
  desfazer,
  editarTempo,
  faltando,
  irPara,
  iniciarMarcacao,
  marcar,
  problemasDeTempo,
  versosMarcados,
} from './marcacao'

describe('marcacao', () => {
  it('marcarPreencheEAvanca', () => {
    const m = marcar(iniciarMarcacao('a b\n\nc'), 1.5)
    expect(m.palavras.map((p) => p.tempo)).toEqual([1.5, null, null])
    expect(m.palavras.map((p) => p.verso)).toEqual([0, 0, 1])
    expect(m.proxima).toBe(1)
  })

  it('marcar com tudo marcado não muda nada', () => {
    let m = iniciarMarcacao('a')
    m = marcar(m, 1)
    expect(marcar(m, 2)).toBe(m)
  })

  it('desfazerVoltaUma', () => {
    const m = desfazer(marcar(marcar(iniciarMarcacao('a b c'), 1), 2))
    expect(m.proxima).toBe(1)
    expect(m.palavras.map((p) => p.tempo)).toEqual([1, null, null])
    const inicio = iniciarMarcacao('a b')
    expect(desfazer(inicio)).toBe(inicio)
  })

  it('irParaTornaAProxima', () => {
    const m = irPara(marcar(marcar(iniciarMarcacao('a b c'), 1), 2), 0)
    expect(m.proxima).toBe(0)
    expect(m.palavras.map((p) => p.tempo)).toEqual([1, 2, null])
    expect(irPara(m, 99).proxima).toBe(3)
    expect(irPara(m, -4).proxima).toBe(0)
  })

  it('editarTempoAceitaFormatos', () => {
    const m = iniciarMarcacao('a b c d')
    expect(editarTempo(m, 0, '12,4').palavras[0].tempo).toBe(12.4)
    expect(editarTempo(m, 0, '12.4').palavras[0].tempo).toBe(12.4)
    expect(editarTempo(m, 0, '0:12.4').palavras[0].tempo).toBe(12.4)
    expect(editarTempo(m, 0, '1:05').palavras[0].tempo).toBe(65)
    expect(editarTempo(editarTempo(m, 0, '3'), 0, 'abc').palavras[0].tempo).toBeNull()
    expect(editarTempo(editarTempo(m, 0, '3'), 0, '').palavras[0].tempo).toBeNull()
  })

  it('versosMarcadosNullSeFaltar e faltando conta', () => {
    let m = iniciarMarcacao('a b\nc')
    expect(faltando(m)).toBe(3)
    m = marcar(marcar(m, 1), 2)
    expect(faltando(m)).toBe(1)
    expect(versosMarcados(m)).toBeNull()
    m = marcar(m, 3)
    expect(faltando(m)).toBe(0)
    expect(versosMarcados(m)).toEqual([
      [
        { texto: 'a', inicio: 1, casou: true },
        { texto: 'b', inicio: 2, casou: true },
      ],
      [{ texto: 'c', inicio: 3, casou: true }],
    ])
  })

  it('letra vazia não tem versos marcados', () => {
    expect(versosMarcados(iniciarMarcacao('  \n '))).toBeNull()
  })

  it('iniciarComTemposAnterioresMantemAsQueNaoMudaram', () => {
    const tempos = [
      { texto: 'a', inicio: 1, fim: 1.5 },
      { texto: 'b', inicio: 2, fim: 2.5 },
      { texto: 'c', inicio: 3, fim: 3.5 },
    ]
    const m = iniciarMarcacao('a x c', tempos)
    expect(m.palavras.map((p) => [p.texto, p.tempo])).toEqual([
      ['a', 1],
      ['x', null],
      ['c', 3],
    ])
    expect(m.proxima).toBe(1)
  })

  it('editarTempoRecusaValorAcimaDaDuracaoDoPlayer', () => {
    const m = iniciarMarcacao('a b')
    expect(editarTempo(m, 0, '30', 20).palavras[0].tempo).toBeNull()
    expect(editarTempo(m, 0, '20', 20).palavras[0].tempo).toBe(20)
    expect(editarTempo(m, 0, '30', null).palavras[0].tempo).toBe(30)
  })

  it('problemasDeTempoAchaMarcaAntesDaAnteriorEAlemDoFim', () => {
    expect(problemasDeTempo([1, null, 5, 3, 12], 10)).toEqual([
      { indice: 3, tipo: 'antes' },
      { indice: 4, tipo: 'alem' },
    ])
    expect(problemasDeTempo([1, 2, 3], 10)).toEqual([])
  })
})
