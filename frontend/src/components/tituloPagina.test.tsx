import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NOME_APP } from '../config'
import { useTituloPagina } from './tituloPagina'

function Tela({ titulo }: { titulo: string }) {
  useTituloPagina(titulo)
  return null
}

describe('useTituloPagina', () => {
  it('põe o título da tela e o nome do app no título da aba', () => {
    const { rerender } = render(<Tela titulo="Buscar músicas" />)
    expect(document.title).toBe(`Buscar músicas · ${NOME_APP}`)
    rerender(<Tela titulo="Suas playlists" />)
    expect(document.title).toBe(`Suas playlists · ${NOME_APP}`)
  })
})
