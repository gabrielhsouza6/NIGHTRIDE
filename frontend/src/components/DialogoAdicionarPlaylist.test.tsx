import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { minhasPlaylists } from '../api/playlists'
import DialogoAdicionarPlaylist from './DialogoAdicionarPlaylist'

vi.mock('../api/playlists', () => ({
  minhasPlaylists: vi.fn(),
  criarPlaylist: vi.fn(),
  adicionarMusica: vi.fn(),
}))

function Pai() {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>
        Abrir diálogo
      </button>
      <DialogoAdicionarPlaylist musicaId={7} aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  )
}

describe('DialogoAdicionarPlaylist', () => {
  beforeEach(() => {
    vi.mocked(minhasPlaylists).mockReset().mockResolvedValue([])
  })

  it('Escape fecha o diálogo e devolve o foco ao botão que abriu', async () => {
    // jsdom não implementa o Escape nativo do <dialog>: imitamos o que o navegador faz (close()).
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') document.querySelector('dialog')?.close()
    }
    document.addEventListener('keydown', aoTeclar)
    try {
      render(<Pai />)
      const botao = screen.getByRole('button', { name: 'Abrir diálogo' })
      await userEvent.click(botao)
      expect(await screen.findByLabelText('Nome da nova playlist')).toBeInTheDocument()
      expect(document.querySelector('dialog')).toHaveAttribute('open')

      // o foco está dentro do diálogo; o Escape o devolve a quem abriu
      act(() => screen.getByRole('button', { name: 'Fechar' }).focus())
      await userEvent.keyboard('{Escape}')

      await waitFor(() => expect(document.querySelector('dialog')).not.toHaveAttribute('open'))
      expect(botao).toHaveFocus()
      expect(screen.queryByLabelText('Nome da nova playlist')).not.toBeInTheDocument()
    } finally {
      document.removeEventListener('keydown', aoTeclar)
    }
  })

  it('o botão Fechar também devolve o foco a quem abriu', async () => {
    render(<Pai />)
    const botao = screen.getByRole('button', { name: 'Abrir diálogo' })
    await userEvent.click(botao)
    await screen.findByLabelText('Nome da nova playlist')

    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }))

    await waitFor(() => expect(botao).toHaveFocus())
    expect(document.querySelector('dialog')).not.toHaveAttribute('open')
  })
})
