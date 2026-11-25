import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import Layout from './Layout'
import { PlayerProvider } from '../player/PlayerContext'

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ usuario: { id: 1, username: 'ana' }, carregando: false, sair: vi.fn() }),
}))

/** O alvo que o ponto "você" mede fica em data-alvo (em jsdom as coordenadas são 0). */
function alvoDoPonto(caminho: string) {
  const { container } = render(
    <MemoryRouter initialEntries={[caminho]}>
      <PlayerProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/playlist/:id" element={<h1>Playlist</h1>} />
            <Route path="/buscar/playlist/:id" element={<h1>Playlist da busca</h1>} />
            <Route path="/musica/:id" element={<h1>Música</h1>} />
          </Route>
        </Routes>
      </PlayerProvider>
    </MemoryRouter>,
  )
  return container.querySelector('[data-alvo]')?.getAttribute('data-alvo')
}

describe('ponto da navegação', () => {
  it('pontoMarcaPlaylistsNaPaginaDeUmaPlaylist', () => {
    expect(alvoDoPonto('/playlist/7')).toBe('/playlists')
  })

  it('pontoMarcaBuscarNaPlaylistAbertaPelaBusca', () => {
    expect(alvoDoPonto('/buscar/playlist/7')).toBe('/buscar')
  })

  it('pontoMarcaInicioNaPaginaDaMusica', () => {
    expect(alvoDoPonto('/musica/3')).toBe('/')
  })
})
