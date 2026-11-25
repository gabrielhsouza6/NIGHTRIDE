import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buscarMusicas, historico } from '../../api/musicas'
import { minhasPlaylists } from '../../api/playlists'
import type { MusicaResumo, PlaylistResumo } from '../../api/tipos'
import Inicio from './Inicio'

vi.mock('../../api/musicas', async (importar) => ({
  ...(await importar<typeof import('../../api/musicas')>()),
  buscarMusicas: vi.fn(),
  historico: vi.fn(),
}))
vi.mock('../../api/playlists', () => ({ minhasPlaylists: vi.fn() }))
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ usuario: { nomeExibicao: 'Ana' }, carregando: false }),
}))
vi.mock('../../player/PlayerContext', () => ({
  usePlayer: () => ({ atual: null, estado: 'parado', tocar: vi.fn(), alternar: vi.fn() }),
}))

function musica(id: number, titulo: string): MusicaResumo {
  return { id, titulo, artista: 'Artista', genero: 'POP', duracaoSegundos: 100, capaUrl: null, origem: 'PUBLICADA', favorita: null }
}

function pagina<T>(...conteudo: T[]) {
  return { conteudo, pagina: 0, totalPaginas: 1, totalItens: conteudo.length }
}

function playlist(id: number, nome: string, publica = false): PlaylistResumo {
  return { id, nome, publica, donoUsername: 'ana', totalMusicas: 3 }
}

function busca(...itens: MusicaResumo[]) {
  return { itens, proximoLocal: itens.length, proximoJamendo: 0, temMais: false, externoIndisponivel: false }
}

function Estado() {
  const { state } = useLocation()
  return <output data-testid="estado">{JSON.stringify(state)}</output>
}

function abrir() {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/playlist/:id" element={<Estado />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Inicio', () => {
  beforeEach(() => {
    vi.mocked(historico).mockReset()
    vi.mocked(minhasPlaylists).mockReset()
    vi.mocked(buscarMusicas).mockReset()
  })

  it('mostra as músicas do histórico, as playlists e as mais tocadas', async () => {
    vi.mocked(historico).mockResolvedValue(pagina(musica(1, 'Maré'), musica(2, 'Brisa')))
    vi.mocked(minhasPlaylists).mockResolvedValue([playlist(7, 'Estrada', true)])
    vi.mocked(buscarMusicas).mockResolvedValue(busca(musica(3, 'Trovão')))
    abrir()

    const recentes = await screen.findByRole('region', { name: 'Ouvidas recentemente' })
    expect(within(recentes).getByText('Maré')).toBeInTheDocument()
    expect(within(recentes).getByText('Brisa')).toBeInTheDocument()

    const playlists = screen.getByRole('region', { name: 'Suas playlists' })
    const link = await within(playlists).findByRole('link', { name: /Estrada/ })
    expect(link).toHaveAttribute('href', '/playlist/7')
    expect(link).toHaveTextContent('Pública')
    expect(within(playlists).getByRole('link', { name: 'Criar playlist' })).toHaveAttribute('href', '/playlists?nova=1')

    const tocadas = screen.getByRole('region', { name: 'Mais tocadas' })
    expect(await within(tocadas).findByText('Trovão')).toBeInTheDocument()
    expect(buscarMusicas).toHaveBeenCalledWith({ q: '' })
  })

  it('o link da playlist leva o state {de: "inicio"} para o botão de voltar', async () => {
    vi.mocked(historico).mockResolvedValue(pagina())
    vi.mocked(minhasPlaylists).mockResolvedValue([playlist(7, 'Estrada')])
    vi.mocked(buscarMusicas).mockResolvedValue(busca())
    abrir()
    fireEvent.click(await screen.findByRole('link', { name: /Estrada/ }))
    expect(await screen.findByTestId('estado')).toHaveTextContent('{"de":"inicio"}')
  })

  it('uma seção que falha não derruba as outras e pode tentar de novo', async () => {
    vi.mocked(historico).mockRejectedValueOnce(new Error('falhou')).mockResolvedValueOnce(pagina(musica(1, 'Maré')))
    vi.mocked(minhasPlaylists).mockResolvedValue([playlist(7, 'Estrada')])
    vi.mocked(buscarMusicas).mockResolvedValue(busca(musica(3, 'Trovão')))
    abrir()

    const recentes = await screen.findByRole('region', { name: 'Ouvidas recentemente' })
    expect(await within(recentes).findByText('Não foi possível carregar.')).toBeInTheDocument()
    expect(await screen.findByText('Trovão')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Estrada/ })).toBeInTheDocument()

    fireEvent.click(within(recentes).getByRole('button', { name: 'Tentar de novo' }))
    expect(await within(recentes).findByText('Maré')).toBeInTheDocument()
    expect(historico).toHaveBeenCalledTimes(2)
    expect(minhasPlaylists).toHaveBeenCalledTimes(1)
  })

  it('histórico com 15 itens mostra só 10', async () => {
    const quinze = Array.from({ length: 15 }, (_, i) => musica(i + 1, `Faixa ${i + 1}`))
    vi.mocked(historico).mockResolvedValue(pagina(...quinze))
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    vi.mocked(buscarMusicas).mockResolvedValue(busca())
    abrir()

    const recentes = await screen.findByRole('region', { name: 'Ouvidas recentemente' })
    expect(await within(recentes).findByText('Faixa 10')).toBeInTheDocument()
    expect(within(recentes).getAllByRole('listitem')).toHaveLength(10)
    expect(within(recentes).queryByText('Faixa 11')).not.toBeInTheDocument()
  })

  it('com tudo vazio, convida a buscar', async () => {
    vi.mocked(historico).mockResolvedValue(pagina())
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    vi.mocked(buscarMusicas).mockResolvedValue(busca())
    abrir()

    expect(await screen.findByRole('heading', { name: 'Comece buscando uma música' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buscar músicas' })).toHaveAttribute('href', '/buscar')
  })

  it('não convida a buscar se alguma seção falhou', async () => {
    vi.mocked(historico).mockRejectedValue(new Error('falhou'))
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    vi.mocked(buscarMusicas).mockResolvedValue(busca())
    abrir()

    await waitFor(() => expect(screen.getByText('Não foi possível carregar.')).toBeInTheDocument())
    expect(screen.queryByRole('heading', { name: 'Comece buscando uma música' })).not.toBeInTheDocument()
  })
})
