import { describe, expect, it } from 'vitest'
import { iniciais } from './iniciais'

describe('iniciais', () => {
  it('usa as letras das duas primeiras palavras, em maiúsculas', () => {
    expect(iniciais('Higher And Higher')).toBe('HA')
  })
  it('com uma palavra devolve uma letra', () => {
    expect(iniciais('rust')).toBe('R')
  })
  it('vazio ou só espaços devolve ?', () => {
    expect(iniciais('')).toBe('?')
    expect(iniciais('   ')).toBe('?')
  })
})
