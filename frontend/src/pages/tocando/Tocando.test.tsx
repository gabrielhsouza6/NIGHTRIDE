import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MusicaResumo } from '../../api/tipos'
import { PlayerProvider, usePlayer } from '../../player/PlayerContext'
import Tocando from './Tocando'

const obterLetra = vi.fn()
vi.mock('../../api/musicas', () => ({
  obterLetra: (id: number) => obterLetra(id),
  urlAudio: (id: number) => `/api/musicas/${id}/audio`,
  urlCapa: () => null,
  registrarReproducao: () => Promise.resolve(1),
}))
vi.mock('../../api/sessao', () => ({ lerSessao: () => null }))
let usuario: { id: number; username: string } | null = null
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ usuario }) }))
const minhasPlaylists = vi.fn()
const playlistsFavoritas = vi.fn()
const obterPlaylist = vi.fn()
vi.mock('../../api/playlists', () => ({
  minhasPlaylists: () => minhasPlaylists(),
  playlistsFavoritas: () => playlistsFavoritas(),
  obterPlaylist: (id: number) => obterPlaylist(id),
}))

function musica(id: number): MusicaResumo {
  return { id, titulo: `Música ${id}`, artista: 'Artista', genero: 'POP', duracaoSegundos: 200, capaUrl: null, origem: 'PUBLICADA', favorita: null }
}

let player: ReturnType<typeof usePlayer>
function Espiao() {
  player = usePlayer()
  return null
}

function Banco() {
  return (
    <>
      <h1>Seu banco</h1>
      <Link to="/tocando">Olhar pela janela</Link>
    </>
  )
}

function montar(caminho = '/tocando') {
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <PlayerProvider>
        <Espiao />
        <Routes>
          <Route path="/" element={<Banco />} />
          <Route path="/tocando" element={<Tocando />} />
        </Routes>
      </PlayerProvider>
    </MemoryRouter>,
  )
}

describe('Tocando', () => {
  beforeEach(() => {
    obterLetra.mockReset()
    minhasPlaylists.mockReset()
    playlistsFavoritas.mockReset().mockResolvedValue([])
    obterPlaylist.mockReset()
    usuario = null
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sem música tocando, volta para o banco', () => {
    montar()
    expect(screen.getByRole('heading', { name: 'Seu banco' })).toBeInTheDocument()
  })

  it('mostra a letra e as próximas paradas, com a atual marcada', async () => {
    obterLetra.mockResolvedValue({ letra: 'A maré subiu sem avisar', origem: 'PUBLICADOR' })
    montar('/')
    const lista = [1, 2, 3, 4, 5].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    expect(await screen.findByText('A maré subiu sem avisar')).toBeInTheDocument()
    const paradas = screen.getByRole('region', { name: 'Próximas paradas' })
    const itens = within(paradas).getAllByRole('listitem')
    expect(itens).toHaveLength(4)
    expect(itens[0]).toHaveAttribute('aria-current', 'true')
  })

  it('letra com tempos destaca o verso da posição atual e credita a fonte', async () => {
    obterLetra.mockResolvedValue({
      letra: 'um\ndois',
      origem: 'LRCLIB',
      sincronizada: '[00:00.00] um\n[00:30.00] dois',
    })
    montar('/')
    const lista = [1, 2].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    const letra = screen.getByRole('region', { name: 'Letra' })
    expect(await within(letra).findByText('um')).toHaveAttribute('aria-current', 'true')
    expect(within(letra).getByText('dois')).not.toHaveAttribute('aria-current')

    const audio = document.querySelector('audio') as HTMLAudioElement
    Object.defineProperty(audio, 'currentTime', { configurable: true, value: 31 })
    act(() => {
      audio.dispatchEvent(new Event('timeupdate'))
    })
    expect(within(letra).getByText('dois')).toHaveAttribute('aria-current', 'true')
    expect(within(letra).getByText('Letra do LRCLIB, base aberta de letras.')).toBeInTheDocument()
  })

  it('tocar numa parada pula para ela', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    const lista = [1, 2, 3].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    expect(await screen.findByText('Letra indisponível para esta música.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tocar Música 3' }))
    expect(player.atual?.id).toBe(3)
    expect(screen.getByText('Fim da linha: esta é a última música da fila.')).toBeInTheDocument()
  })

  it('sem conta não oferece trocar de playlist', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await screen.findByText('Letra indisponível para esta música.')
    expect(screen.queryByRole('region', { name: 'Trocar de playlist' })).not.toBeInTheDocument()
    expect(minhasPlaylists).not.toHaveBeenCalled()
  })

  it('escolher uma playlist toca ela do começo, sem sair da janela', async () => {
    usuario = { id: 1, username: 'ana' }
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    minhasPlaylists.mockResolvedValue([
      { id: 7, nome: 'Estrada', publica: false, donoUsername: 'ana', totalMusicas: 2 },
      { id: 8, nome: 'Vazia', publica: false, donoUsername: 'ana', totalMusicas: 0 },
    ])
    obterPlaylist.mockResolvedValue({
      id: 7, nome: 'Estrada', descricao: null, publica: false, dono: null, souDono: true,
      itens: [10, 11].map((id, i) => ({ itemId: id, posicao: i, musica: musica(id) })),
    })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    const secao = await screen.findByRole('region', { name: 'Trocar de playlist' })
    const campo = await within(secao).findByRole('combobox', { name: 'Playlist' })
    expect(within(campo).getByRole('option', { name: 'Vazia (0 músicas)' })).toBeDisabled()
    await userEvent.selectOptions(campo, '7')
    await userEvent.click(within(secao).getByRole('button', { name: 'Tocar playlist' }))

    expect(obterPlaylist).toHaveBeenCalledWith(7)
    await screen.findByRole('heading', { name: 'Tocando agora: Música 10' })
    expect(player.fila?.itens.map((m) => m.id)).toEqual([10, 11])
  })

  it('também oferece as playlists favoritas, de outras pessoas', async () => {
    usuario = { id: 1, username: 'ana' }
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    minhasPlaylists.mockResolvedValue([])
    playlistsFavoritas.mockResolvedValue([
      { id: 9, nome: 'Madrugada', publica: true, donoUsername: 'bruno', totalMusicas: 1 },
    ])
    obterPlaylist.mockResolvedValue({
      id: 9, nome: 'Madrugada', descricao: null, publica: true, dono: null, souDono: false,
      itens: [{ itemId: 20, posicao: 0, musica: musica(20) }],
    })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    const secao = await screen.findByRole('region', { name: 'Trocar de playlist' })
    const campo = await within(secao).findByRole('combobox', { name: 'Playlist' })
    expect(within(campo).queryByRole('group')).not.toBeInTheDocument()
    await userEvent.selectOptions(campo, '9')
    await userEvent.click(within(secao).getByRole('button', { name: 'Tocar playlist' }))

    expect(obterPlaylist).toHaveBeenCalledWith(9)
    await screen.findByRole('heading', { name: 'Tocando agora: Música 20' })
  })
})
