import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Layout from './Layout'
import { useLetreiro } from './letreiroContexto'
import { PlayerProvider } from '../player/PlayerContext'

const sair = vi.fn()
let usuario: { id: number; username: string } | null = null

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ usuario, carregando: false, sair }),
}))

function Busca() {
  useLetreiro('BUSCA', 'Buscar músicas')
  return <h1>Tela de busca</h1>
}

function renderizar(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <PlayerProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/buscar" element={<Busca />} />
            <Route path="/entrar" element={<h1>Entrar</h1>} />
            <Route path="/musica/:id" element={<h1>Música</h1>} />
          </Route>
        </Routes>
      </PlayerProvider>
    </MemoryRouter>,
  )
}

describe('Layout', () => {
  beforeEach(() => {
    sair.mockClear()
    usuario = { id: 1, username: 'ana' }
  })

  it('mostra os cinco links de navegação e marca a rota atual', () => {
    renderizar('/buscar')
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    for (const nome of ['Início', 'Buscar', 'Favoritas', 'Playlists', 'Publicar']) {
      expect(within(nav).getByRole('link', { name: nome })).toBeInTheDocument()
    }
    expect(within(nav).getByRole('link', { name: 'Buscar' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current')
  })

  it('mostra no letreiro o que a tela define', () => {
    renderizar('/buscar')
    expect(screen.getByText('BUSCA')).toBeInTheDocument()
    expect(screen.getByText('Buscar músicas')).toBeInTheDocument()
  })

  it('Sair encerra a sessão e leva para a entrada', async () => {
    renderizar('/buscar')
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }))
    expect(sair).toHaveBeenCalledOnce()
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('visitante na página pública vê só o link Entrar', () => {
    usuario = null
    renderizar('/musica/7')
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(nav).getAllByRole('link')).toHaveLength(1)
    expect(within(nav).getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar?voltar=%2Fmusica%2F7')
  })

  it('nas telas de entrada não há navegação', () => {
    usuario = null
    renderizar('/entrar')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })
})
