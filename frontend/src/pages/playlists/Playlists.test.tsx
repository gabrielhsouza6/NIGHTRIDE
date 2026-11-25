import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { criarPlaylist, minhasPlaylists } from '../../api/playlists'
import Playlists from './Playlists'

vi.mock('../../api/playlists', () => ({ minhasPlaylists: vi.fn(), criarPlaylist: vi.fn() }))

function abrir() {
  render(
    <MemoryRouter>
      <Playlists />
    </MemoryRouter>,
  )
}

describe('Playlists', () => {
  beforeEach(() => {
    vi.mocked(minhasPlaylists).mockReset()
    vi.mocked(criarPlaylist).mockReset()
  })

  it('erro 500 na carga mostra a mensagem num alerta e não mostra o estado vazio', async () => {
    vi.mocked(minhasPlaylists).mockRejectedValue(new ErroApi(500, 'Algo deu errado. Tente de novo.'))
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo.')
    expect(screen.queryByRole('heading', { name: 'Nenhuma playlist ainda' })).not.toBeInTheDocument()
  })

  it('lista vazia mostra o estado vazio', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    expect(await screen.findByRole('heading', { name: 'Nenhuma playlist ainda' })).toBeInTheDocument()
    expect(screen.getByText('Dê um nome acima para criar a primeira.')).toBeInTheDocument()
  })
})
