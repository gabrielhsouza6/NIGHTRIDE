import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { desfavoritar, favoritar } from '../api/favoritos'
import { FavoritosProvider } from '../favoritos/FavoritosContext'
import BotaoFavorito from './BotaoFavorito'

vi.mock('../api/favoritos', () => ({
  favoritar: vi.fn(),
  desfavoritar: vi.fn(),
}))

describe('BotaoFavorito', () => {
  beforeEach(() => {
    vi.mocked(favoritar).mockReset()
    vi.mocked(desfavoritar).mockReset()
  })

  it('muda aria-pressed na hora do clique e chama a API', async () => {
    let resolver: () => void = () => {}
    vi.mocked(favoritar).mockReturnValue(new Promise<void>((r) => (resolver = r)))
    render(<BotaoFavorito musicaId={7} favorita={false} />)
    const botao = screen.getByRole('button', { name: 'Favoritar' })
    expect(botao).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-pressed', 'true')
    expect(favoritar).toHaveBeenCalledWith(7)
    resolver()
  })

  it('o nome acessível cita a música e não muda com o estado', async () => {
    vi.mocked(favoritar).mockResolvedValue(undefined)
    render(<BotaoFavorito musicaId={7} favorita={false} titulo="Maré" />)
    await userEvent.click(screen.getByRole('button', { name: 'Favoritar Maré' }))
    expect(screen.getByRole('button', { name: 'Favoritar Maré' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('desfavorita quando já é favorita', async () => {
    vi.mocked(desfavoritar).mockResolvedValue(undefined)
    render(<BotaoFavorito musicaId={7} favorita />)
    const botao = screen.getByRole('button', { name: 'Favoritar' })
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-pressed', 'false')
    expect(desfavoritar).toHaveBeenCalledWith(7)
  })

  it('volta ao estado anterior e avisa quando a API recusa', async () => {
    vi.mocked(favoritar).mockRejectedValue(new Error('falhou'))
    const aoMudar = vi.fn()
    render(<BotaoFavorito musicaId={7} favorita={false} aoMudar={aoMudar} />)
    const botao = screen.getByRole('button', { name: 'Favoritar' })
    await userEvent.click(botao)
    await waitFor(() => expect(botao).toHaveAttribute('aria-pressed', 'false'))
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar. Tente de novo.')
    expect(screen.getByText('Não foi possível salvar. Tente de novo.')).toBeVisible()
    expect(aoMudar).toHaveBeenNthCalledWith(1, true)
    expect(aoMudar).toHaveBeenNthCalledWith(2, false)
  })

  it('ignora cliques enquanto a requisição está em andamento', async () => {
    let resolver: () => void = () => {}
    vi.mocked(favoritar).mockReturnValue(new Promise<void>((r) => (resolver = r)))
    render(<BotaoFavorito musicaId={7} favorita={false} />)
    const botao = screen.getByRole('button', { name: 'Favoritar' })
    await userEvent.click(botao)
    await userEvent.click(botao)
    expect(favoritar).toHaveBeenCalledTimes(1)
    expect(desfavoritar).not.toHaveBeenCalled()
    expect(botao).toHaveAttribute('aria-pressed', 'true')
    resolver()
  })

  it('dois botões da mesma música no provider enviam uma só requisição', async () => {
    let resolver: () => void = () => {}
    vi.mocked(favoritar).mockReturnValue(new Promise<void>((r) => (resolver = r)))
    render(
      <FavoritosProvider>
        <BotaoFavorito musicaId={7} favorita={false} titulo="Cartão" />
        <BotaoFavorito musicaId={7} favorita={false} titulo="Player" />
      </FavoritosProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Favoritar Cartão' }))
    await userEvent.click(screen.getByRole('button', { name: 'Favoritar Player' }))
    expect(favoritar).toHaveBeenCalledTimes(1)
    expect(desfavoritar).not.toHaveBeenCalled()
    resolver()
  })

  it('o aviso de erro some sozinho', async () => {
    vi.useFakeTimers()
    try {
      vi.mocked(favoritar).mockRejectedValue(new Error('falhou'))
      render(<BotaoFavorito musicaId={7} favorita={false} />)
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Favoritar' }))
      })
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar')
      await act(async () => {
        vi.advanceTimersByTime(4000)
      })
      expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    } finally {
      vi.useRealTimers()
    }
  })
})
