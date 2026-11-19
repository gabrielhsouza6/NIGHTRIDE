import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { favoritar } from '../api/favoritos'
import type { MusicaResumo } from '../api/tipos'
import BarraPlayer from '../components/BarraPlayer'
import CartaoMusica from '../components/CartaoMusica'
import { PlayerProvider, usePlayer } from '../player/PlayerContext'
import { FavoritosProvider } from './FavoritosContext'

vi.mock('../api/sessao', () => ({ lerSessao: () => null }))
vi.mock('../api/favoritos', () => ({ favoritar: vi.fn(), desfavoritar: vi.fn() }))

const faixa: MusicaResumo = {
  id: 5,
  titulo: 'Maré',
  artista: 'Clara',
  genero: 'POP',
  duracaoSegundos: 100,
  capaUrl: null,
  origem: 'PUBLICADA',
  favorita: false,
}

function Tocador() {
  const { tocar } = usePlayer()
  return <button onClick={() => tocar(faixa, [faixa])}>iniciar</button>
}

describe('FavoritosProvider', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.mocked(favoritar).mockResolvedValue(undefined)
  })

  it('favoritar no cartão marca o coração do player para a mesma música', async () => {
    render(
      <MemoryRouter>
        <FavoritosProvider>
          <PlayerProvider>
            <CartaoMusica musica={faixa} lista={[faixa]} />
            <Tocador />
            <BarraPlayer />
          </PlayerProvider>
        </FavoritosProvider>
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'iniciar' }))
    const [doCartao, doPlayer] = screen.getAllByRole('button', { name: 'Favoritar Maré' })
    expect(doPlayer).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(doCartao)
    expect(doPlayer).toHaveAttribute('aria-pressed', 'true')
    expect(doCartao).toHaveAttribute('aria-pressed', 'true')
  })

  it('descarta as escolhas guardadas quando outra conta entra', async () => {
    render(
      <MemoryRouter>
        <FavoritosProvider>
          <PlayerProvider>
            <CartaoMusica musica={faixa} lista={[faixa]} />
          </PlayerProvider>
        </FavoritosProvider>
      </MemoryRouter>,
    )
    const botao = screen.getByRole('button', { name: /Favoritar/ })
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-pressed', 'true')
    act(() => {
      window.dispatchEvent(new Event('sessao:entrou'))
    })
    expect(screen.getByRole('button', { name: /Favoritar/ })).toHaveAttribute('aria-pressed', 'false')
  })
})
