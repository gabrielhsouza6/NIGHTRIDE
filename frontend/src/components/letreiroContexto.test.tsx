import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NOME_APP } from '../config'
import { useLetreiro } from './letreiroContexto'

function Tela({ destino }: { destino: string }) {
  useLetreiro('BUSCA', destino)
  return null
}

describe('useLetreiro', () => {
  it('põe o destino e o nome do app no título da aba', () => {
    const { rerender } = render(<Tela destino="Buscar músicas" />)
    expect(document.title).toBe(`Buscar músicas · ${NOME_APP}`)
    rerender(<Tela destino="Suas playlists" />)
    expect(document.title).toBe(`Suas playlists · ${NOME_APP}`)
  })
})
