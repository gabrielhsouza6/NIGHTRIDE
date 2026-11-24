import { describe, expect, it } from 'vitest'
import { lugarDaRota, sentido } from './lugares'

describe('lugarDaRota', () => {
  it.each([
    ['/entrar', 'ponto'],
    ['/cadastrar', 'ponto'],
    ['/buscar', 'mapa'],
    ['/', 'banco'],
    ['/musica/7', 'banco'],
    ['/tocando', 'janela'],
    ['/favoritos', 'bagageiro'],
    ['/playlists', 'bagageiro'],
    ['/playlist/3', 'bagageiro'],
    ['/publicar', 'fundao'],
    ['/musica/7/editar', 'fundao'],
  ])('%s fica em %s', (caminho, lugar) => {
    expect(lugarDaRota(caminho)).toBe(lugar)
  })
})

describe('sentido', () => {
  it('andar do banco para o bagageiro é ir para o fundo', () => {
    expect(sentido('banco', 'bagageiro')).toBe('fundo')
  })

  it('ir do fundão ao mapa da linha é ir para a frente', () => {
    expect(sentido('fundao', 'mapa')).toBe('frente')
  })

  it('do banco para a janela não se anda', () => {
    expect(sentido('banco', 'janela')).toBeNull()
  })
})
