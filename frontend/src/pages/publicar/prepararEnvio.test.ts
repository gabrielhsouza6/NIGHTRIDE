import { describe, expect, it } from 'vitest'
import type { VersoAlinhado } from './alinharLetra'
import { prepararEnvio } from './prepararEnvio'

const verso = (...p: Array<[string, number, boolean?]>): VersoAlinhado =>
  p.map(([texto, inicio, casou]) => ({ texto, inicio, casou: casou ?? true }))

describe('prepararEnvio: modelo', () => {
  it('limita os tempos estimados a [0, duração] e nunca deixa andar para trás', () => {
    const r = prepararEnvio([verso(['a', 5], ['b', 3, false], ['c', 99, false], ['d', 10])], 10, 'modelo')
    expect(r).toEqual({
      ok: true,
      lrc: '[00:05.00] <00:05.00>a <00:05.00>b <00:10.00>c <00:10.00>d',
      semReconhecer: false,
    })
  })

  it('tempos casados ficam como estão', () => {
    const r = prepararEnvio([verso(['a', 1.5], ['b', 2.25])], 10, 'modelo')
    expect(r).toMatchObject({ ok: true, lrc: '[00:01.50] <00:01.50>a <00:02.25>b' })
  })

  it('sem nenhuma palavra casada, vai sem tempos', () => {
    const r = prepararEnvio([verso(['a', 0, false], ['b', 0.3, false])], 10, 'modelo')
    expect(r).toEqual({ ok: true, lrc: null, semReconhecer: true })
  })

  it('sem duração conhecida só garante a ordem', () => {
    const r = prepararEnvio([verso(['a', 5], ['b', 3, false])], null, 'modelo')
    expect(r).toMatchObject({ ok: true, lrc: '[00:05.00] <00:05.00>a <00:05.00>b' })
  })
})

describe('prepararEnvio: à mão', () => {
  it('manda como está quando tudo está em ordem', () => {
    const r = prepararEnvio([verso(['a', 1], ['b', 2])], 10, 'manual')
    expect(r).toMatchObject({ ok: true, lrc: '[00:01.00] <00:01.00>a <00:02.00>b' })
  })

  it('recusa marca antes da anterior e diz qual palavra', () => {
    const r = prepararEnvio([verso(['a', 72.4], ['volta', 5])], 100, 'manual')
    expect(r).toEqual({
      ok: false,
      mensagem: 'O tempo de "volta" (0:05.0) vem antes do da palavra anterior.',
      indice: 1,
    })
  })

  it('recusa marca que passa do fim da música (com 1 s de folga)', () => {
    expect(prepararEnvio([verso(['a', 11])], 10, 'manual')).toMatchObject({ ok: true })
    expect(prepararEnvio([verso(['a', 1], ['fim', 11.5])], 10, 'manual')).toEqual({
      ok: false,
      mensagem: 'O tempo de "fim" passa do fim da música.',
      indice: 1,
    })
  })
})
