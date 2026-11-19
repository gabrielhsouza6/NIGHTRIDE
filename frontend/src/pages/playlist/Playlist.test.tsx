import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { apagarPlaylist, editarPlaylist, obterPlaylist, removerItem, reordenar } from '../../api/playlists'
import type { PlaylistDetalhe, PlaylistItemResponse } from '../../api/tipos'
import Playlist from './Playlist'

vi.mock('../../api/playlists', () => ({
  obterPlaylist: vi.fn(),
  editarPlaylist: vi.fn(),
  apagarPlaylist: vi.fn(),
  removerItem: vi.fn(),
  reordenar: vi.fn(),
}))

const tocar = vi.fn()
vi.mock('../../player/PlayerContext', () => ({
  usePlayer: () => ({ atual: null, estado: 'parado', tocar, alternar: vi.fn() }),
}))

function item(itemId: number, musicaId: number, titulo: string): PlaylistItemResponse {
  return {
    itemId,
    posicao: itemId - 1,
    musica: {
      id: musicaId,
      titulo,
      artista: 'Banda',
      genero: 'POP',
      duracaoSegundos: 120,
      capaUrl: null,
      origem: 'PUBLICADA',
      favorita: null,
    },
  }
}

function playlist(parcial: Partial<PlaylistDetalhe> = {}): PlaylistDetalhe {
  return {
    id: 5,
    nome: 'Estrada',
    descricao: null,
    publica: false,
    dono: { username: 'ana', nomeExibicao: 'Ana Lima' },
    souDono: true,
    itens: [item(1, 10, 'Sal da Tarde'), item(2, 11, 'Ladeira'), item(3, 12, 'Fim de Feira')],
    ...parcial,
  }
}

function comOrdem(ids: number[]): PlaylistDetalhe {
  const base = playlist().itens
  return playlist({ itens: ids.map((id) => base.find((i) => i.itemId === id)!) })
}

function abrir() {
  render(
    <MemoryRouter initialEntries={['/playlist/5']}>
      <Routes>
        <Route path="/playlist/:id" element={<Playlist />} />
        <Route path="/playlists" element={<p>Lista de playlists</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function titulos(): string[] {
  return screen.getAllByRole('listitem').map((li) => li.querySelector('a')?.textContent ?? '')
}

describe('Playlist', () => {
  beforeEach(() => {
    tocar.mockReset()
    vi.mocked(obterPlaylist).mockReset().mockResolvedValue(playlist())
    vi.mocked(editarPlaylist).mockReset()
    vi.mocked(apagarPlaylist).mockReset().mockResolvedValue(undefined)
    vi.mocked(removerItem).mockReset().mockResolvedValue(undefined)
    vi.mocked(reordenar).mockReset()
  })

  it('dono reordena: chama reordenar com os itemId na nova ordem e mantém o foco no botão', async () => {
    vi.mocked(reordenar).mockResolvedValue(comOrdem([2, 1, 3]))
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Descer Sal da Tarde' }))
    await waitFor(() => expect(reordenar).toHaveBeenCalledWith(5, [2, 1, 3]))
    expect(titulos()).toEqual(['Ladeira', 'Sal da Tarde', 'Fim de Feira'])
    expect(screen.getByRole('button', { name: 'Descer Sal da Tarde' })).toHaveFocus()
  })

  it('API rejeita: a ordem anterior volta e o aviso aparece', async () => {
    let falhar: (e: unknown) => void = () => {}
    vi.mocked(reordenar).mockReturnValue(new Promise((_, rej) => (falhar = rej)))
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Descer Sal da Tarde' }))
    expect(titulos()).toEqual(['Ladeira', 'Sal da Tarde', 'Fim de Feira'])
    falhar(new ErroApi(500, 'x'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível mudar a ordem. Tente de novo.')
    expect(titulos()).toEqual(['Sal da Tarde', 'Ladeira', 'Fim de Feira'])
  })

  it('dois movimentos rápidos: só a última ordem completa é enviada depois do primeiro pedido', async () => {
    let resolver1: (p: PlaylistDetalhe) => void = () => {}
    vi.mocked(reordenar)
      .mockReturnValueOnce(new Promise((res) => (resolver1 = res)))
      .mockResolvedValueOnce(comOrdem([2, 3, 1]))
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Descer Sal da Tarde' }))
    fireEvent.click(screen.getByRole('button', { name: 'Descer Sal da Tarde' }))
    expect(reordenar).toHaveBeenCalledTimes(1)
    expect(reordenar).toHaveBeenLastCalledWith(5, [2, 1, 3])
    resolver1(comOrdem([2, 1, 3]))
    await waitFor(() => expect(reordenar).toHaveBeenCalledTimes(2))
    expect(reordenar).toHaveBeenLastCalledWith(5, [2, 3, 1])
    await waitFor(() => expect(titulos()).toEqual(['Ladeira', 'Fim de Feira', 'Sal da Tarde']))
  })

  it('dois pedidos falham: a tela volta à última ordem confirmada', async () => {
    let rejeitar1: (e: unknown) => void = () => {}
    vi.mocked(reordenar)
      .mockReturnValueOnce(new Promise((_, rej) => (rejeitar1 = rej)))
      .mockRejectedValueOnce(new ErroApi(500, 'x'))
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Descer Sal da Tarde' }))
    fireEvent.click(screen.getByRole('button', { name: 'Descer Sal da Tarde' }))
    rejeitar1(new ErroApi(500, 'x'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível mudar a ordem. Tente de novo.')
    expect(reordenar).toHaveBeenCalledTimes(2)
    expect(titulos()).toEqual(['Sal da Tarde', 'Ladeira', 'Fim de Feira'])
  })

  it('remover fica bloqueado enquanto a ordem está sendo gravada', async () => {
    vi.mocked(reordenar).mockReturnValue(new Promise(() => {}))
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Descer Sal da Tarde' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remover Ladeira' }))
    expect(removerItem).not.toHaveBeenCalled()
  })

  it('não dono não vê botões de edição', async () => {
    vi.mocked(obterPlaylist).mockResolvedValue(playlist({ souDono: false, publica: true }))
    abrir()
    expect(await screen.findByRole('heading', { level: 1, name: 'Estrada' })).toBeInTheDocument()
    expect(screen.getByText('Pública')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Subir|Descer|Remover|Renomear|Apagar|Tornar/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tocar' })).toBeInTheDocument()
  })

  it('"Tocar" usa os itens como fila, começando pelo primeiro', async () => {
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Tocar' }))
    const [musica, lista] = tocar.mock.calls[0]
    expect(musica.id).toBe(10)
    expect(lista.map((m: { id: number }) => m.id)).toEqual([10, 11, 12])
  })

  it('tocar uma parada começa daquele item', async () => {
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Tocar Ladeira' }))
    expect(tocar.mock.calls[0][0].id).toBe(11)
    expect(tocar.mock.calls[0][1]).toHaveLength(3)
  })

  it('playlist inexistente (404) avisa', async () => {
    vi.mocked(obterPlaylist).mockRejectedValue(new ErroApi(404, 'x'))
    abrir()
    expect(await screen.findByText('Esta playlist não está disponível.')).toBeInTheDocument()
  })

  it('vazia mostra a orientação', async () => {
    vi.mocked(obterPlaylist).mockResolvedValue(playlist({ itens: [] }))
    abrir()
    expect(await screen.findByText('Playlist vazia. Use “Adicionar à playlist” em qualquer música.')).toBeInTheDocument()
  })

  it('alternar visibilidade envia publica explícito', async () => {
    vi.mocked(editarPlaylist).mockResolvedValue(playlist({ publica: true }))
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Tornar pública' }))
    await waitFor(() => expect(editarPlaylist).toHaveBeenCalledWith(5, { nome: 'Estrada', publica: true }))
    expect(await screen.findByRole('button', { name: 'Tornar privada' })).toBeInTheDocument()
  })

  it('remover item chama a API e tira da linha', async () => {
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Remover Ladeira' }))
    await waitFor(() => expect(removerItem).toHaveBeenCalledWith(5, 2))
    await waitFor(() => expect(titulos()).toEqual(['Sal da Tarde', 'Fim de Feira']))
  })

  it('apagar pede confirmação e volta para /playlists', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true)
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar playlist' }))
    expect(confirmar).toHaveBeenCalledWith('Apagar “Estrada”? As músicas continuam no app.')
    expect(await screen.findByText('Lista de playlists')).toBeInTheDocument()
    expect(apagarPlaylist).toHaveBeenCalledWith(5)
    confirmar.mockRestore()
  })

  it('apagar cancelado não chama a API', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false)
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar playlist' }))
    expect(apagarPlaylist).not.toHaveBeenCalled()
    confirmar.mockRestore()
  })
})
