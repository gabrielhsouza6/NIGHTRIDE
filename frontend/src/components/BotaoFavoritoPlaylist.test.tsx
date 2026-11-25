import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { desfavoritarPlaylist, favoritarPlaylist } from '../api/playlists'
import BotaoFavoritoPlaylist from './BotaoFavoritoPlaylist'

vi.mock('../api/playlists', () => ({
  favoritarPlaylist: vi.fn(),
  desfavoritarPlaylist: vi.fn(),
}))

describe('BotaoFavoritoPlaylist', () => {
  beforeEach(() => {
    vi.mocked(favoritarPlaylist).mockReset()
    vi.mocked(desfavoritarPlaylist).mockReset()
  })

  it('clique favorita na hora e chama a API', async () => {
    vi.mocked(favoritarPlaylist).mockResolvedValue(undefined)
    render(<BotaoFavoritoPlaylist playlistId={4} favorita={false} />)
    const botao = screen.getByRole('button', { name: 'Favoritar playlist' })
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-pressed', 'true')
    expect(favoritarPlaylist).toHaveBeenCalledWith(4)
  })

  it('desfavorita quando já é favorita', async () => {
    vi.mocked(desfavoritarPlaylist).mockResolvedValue(undefined)
    render(<BotaoFavoritoPlaylist playlistId={4} favorita />)
    const botao = screen.getByRole('button', { name: 'Favoritar playlist' })
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-pressed', 'false')
    expect(desfavoritarPlaylist).toHaveBeenCalledWith(4)
  })

  it('erro reverte e mostra o aviso', async () => {
    vi.mocked(favoritarPlaylist).mockRejectedValue(new Error('falhou'))
    render(<BotaoFavoritoPlaylist playlistId={4} favorita={false} />)
    const botao = screen.getByRole('button', { name: 'Favoritar playlist' })
    await userEvent.click(botao)
    await waitFor(() => expect(botao).toHaveAttribute('aria-pressed', 'false'))
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar. Tente de novo.')
  })

  it('segundo clique durante o pedido não chama de novo', async () => {
    let resolver: () => void = () => {}
    vi.mocked(favoritarPlaylist).mockReturnValue(new Promise<void>((r) => (resolver = r)))
    render(<BotaoFavoritoPlaylist playlistId={4} favorita={false} />)
    const botao = screen.getByRole('button', { name: 'Favoritar playlist' })
    await userEvent.click(botao)
    await userEvent.click(botao)
    expect(favoritarPlaylist).toHaveBeenCalledTimes(1)
    expect(desfavoritarPlaylist).not.toHaveBeenCalled()
    resolver()
  })
})
