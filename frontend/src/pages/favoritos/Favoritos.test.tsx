import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { listarFavoritas } from '../../api/favoritos'
import Favoritos from './Favoritos'

vi.mock('../../api/favoritos', async (importar) => ({
  ...(await importar<typeof import('../../api/favoritos')>()),
  listarFavoritas: vi.fn(),
}))
vi.mock('../../player/PlayerContext', () => ({
  usePlayer: () => ({ atual: null, estado: 'parado', tocar: vi.fn(), alternar: vi.fn() }),
}))

function abrir() {
  render(
    <MemoryRouter>
      <Favoritos />
    </MemoryRouter>,
  )
}

describe('Favoritos', () => {
  beforeEach(() => {
    vi.mocked(listarFavoritas).mockReset()
  })

  it('erro 500 na carga mostra a mensagem num alerta e esconde a lista', async () => {
    vi.mocked(listarFavoritas).mockRejectedValue(new ErroApi(500, 'Algo deu errado. Tente de novo.'))
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo.')
    expect(screen.queryByRole('button', { name: 'Tocar tudo' })).not.toBeInTheDocument()
  })

  it('lista vazia mostra o estado vazio com link para buscar', async () => {
    vi.mocked(listarFavoritas).mockResolvedValue({ conteudo: [], pagina: 0, totalPaginas: 1, totalItens: 0 })
    abrir()
    expect(await screen.findByRole('heading', { name: 'Nenhuma favorita ainda' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buscar músicas' })).toHaveAttribute('href', '/buscar')
    expect(screen.queryByRole('button', { name: 'Tocar tudo' })).not.toBeInTheDocument()
  })
})
