import { describe, expect, it } from 'vitest'
import type { MusicaResumo } from '../api/tipos'
import { anterior, continuarCom, deveRegistrar, proxima, type Fila } from './fila'

function musica(id: number): MusicaResumo {
  return {
    id,
    titulo: `Música ${id}`,
    artista: 'Artista',
    genero: 'POP',
    duracaoSegundos: 200,
    capaUrl: null,
    origem: 'PUBLICADA',
    favorita: null,
  }
}

const fila: Fila = { itens: [musica(1), musica(2), musica(3)], indice: 1 }

describe('proxima', () => {
  it('avança um índice', () => {
    expect(proxima(fila)?.indice).toBe(2)
  })

  it('no último devolve null', () => {
    expect(proxima({ ...fila, indice: 2 })).toBeNull()
  })
})

describe('anterior', () => {
  it('com posição 5 reinicia a mesma música', () => {
    const r = anterior(fila, 5)
    expect(r.reiniciar).toBe(true)
    expect(r.fila).toBe(fila)
  })

  it('com posição 2 e índice 1 volta para o índice 0', () => {
    const r = anterior(fila, 2)
    expect(r.reiniciar).toBe(false)
    expect(r.fila.indice).toBe(0)
  })

  it('no primeiro reinicia mesmo com pouco tempo tocado', () => {
    const r = anterior({ ...fila, indice: 0 }, 1)
    expect(r.reiniciar).toBe(true)
    expect(r.fila.indice).toBe(0)
  })
})

describe('deveRegistrar', () => {
  it('só a partir de 30 s', () => {
    expect(deveRegistrar(29, 200, false)).toBe(false)
    expect(deveRegistrar(30, 200, false)).toBe(true)
  })

  it('música curta registra no fim', () => {
    expect(deveRegistrar(10, 10, false)).toBe(true)
  })

  it('duração desconhecida usa 30 s', () => {
    expect(deveRegistrar(20, 0, false)).toBe(false)
    expect(deveRegistrar(30, 0, false)).toBe(true)
  })

  it('não registra duas vezes', () => {
    expect(deveRegistrar(40, 200, true)).toBe(false)
  })
})

describe('continuarCom', () => {
  it('põe as sugestões no fim, sem repetir o que já está na fila, e marca onde começam', () => {
    const f: Fila = { itens: [musica(1), musica(2)], indice: 1 }
    const nova = continuarCom(f, [musica(2), musica(7), musica(8)])
    expect(nova.itens.map((m) => m.id)).toEqual([1, 2, 7, 8])
    expect(nova.sugeridasDesde).toBe(2)
    expect(nova.indice).toBe(1)
  })

  it('segunda leva de sugestões mantém o começo da primeira', () => {
    const f: Fila = { itens: [musica(1), musica(7)], indice: 1, sugeridasDesde: 1 }
    expect(continuarCom(f, [musica(9)]).sugeridasDesde).toBe(1)
  })

  it('sem nada novo devolve a mesma fila', () => {
    const f: Fila = { itens: [musica(1)], indice: 0 }
    expect(continuarCom(f, [musica(1)])).toBe(f)
  })

  it('andar pela fila não perde a marca das sugestões', () => {
    const f: Fila = { itens: [musica(1), musica(7), musica(8)], indice: 1, sugeridasDesde: 1 }
    expect(proxima(f)?.sugeridasDesde).toBe(1)
    expect(anterior(f, 0).fila.sugeridasDesde).toBe(1)
  })
})
