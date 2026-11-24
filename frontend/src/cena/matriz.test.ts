import { describe, expect, it } from 'vitest'
import { rasterizar } from './matriz'

function linha(m: ReturnType<typeof rasterizar>, y: number): string {
  return Array.from(m.acesos.slice(y * m.colunas, (y + 1) * m.colunas), (v) => (v ? '#' : '.')).join('')
}

describe('rasterizar', () => {
  it('NIGHTRIDE vira 9 letras de 5 pontos com 1 de espaço e margem de 2', () => {
    const m = rasterizar('NIGHTRIDE')
    expect(m.colunas).toBe(9 * 6 - 1 + 4)
    expect(m.linhas).toBe(9)
    // Margens apagadas em volta.
    expect(linha(m, 0)).not.toContain('#')
    expect(linha(m, 8)).not.toContain('#')
    // Primeira linha de cada letra: N, I, G, H, T, R, I, D, E.
    expect(linha(m, 1)).toBe('..#...#..###...###..#...#.#####.####...###..####..#####..')
  })

  it('maiúsculas e sem acento, como num letreiro', () => {
    expect(rasterizar('ônibus').acesos).toEqual(rasterizar('ONIBUS').acesos)
  })

  it('caractere sem desenho vira espaço', () => {
    expect(rasterizar('A☆B').acesos).toEqual(rasterizar('A B').acesos)
  })
})
