import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MusicaResumo } from '../api/tipos'
import { PlayerProvider, usePlayer } from '../player/PlayerContext'
import BarraPlayer from './BarraPlayer'

vi.mock('../api/sessao', () => ({ lerSessao: () => null }))

function musica(id: number): MusicaResumo {
  return {
    id,
    titulo: `Música ${id}`,
    artista: 'Artista',
    genero: 'POP',
    duracaoSegundos: 221,
    capaUrl: null,
    origem: 'PUBLICADA',
    favorita: null,
  }
}

let player: ReturnType<typeof usePlayer>

function Espiao() {
  player = usePlayer()
  return null
}

function montar() {
  render(
    <MemoryRouter>
      <PlayerProvider>
        <Espiao />
        <input aria-label="Campo" />
        <BarraPlayer />
      </PlayerProvider>
    </MemoryRouter>,
  )
  return document.querySelector('audio') as HTMLAudioElement
}

describe('BarraPlayer', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fica escondida sem música', () => {
    montar()
    expect(screen.queryByRole('group', { name: 'Player' })).not.toBeInTheDocument()
  })

  it('mostra título, artista e o carregamento, sem repetir capa nem favoritar (a janela e as páginas mostram)', () => {
    montar()
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    expect(screen.getByText('Música 1')).toBeInTheDocument()
    expect(screen.getByText('Artista')).toBeInTheDocument()
    expect(screen.queryByText('M1')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Favoritar/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pausar' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('link', { name: 'Olhar pela janela' })).toHaveAttribute('href', '/tocando')
  })

  it('o botão principal alterna entre Tocar e Pausar', async () => {
    const audio = montar()
    act(() => player.tocar(musica(1)))
    fireEvent.playing(audio)
    await userEvent.click(screen.getByRole('button', { name: 'Pausar' }))
    expect(screen.getByRole('button', { name: 'Tocar' })).toBeInTheDocument()
  })

  it('a posição é um controle acessível com texto de valor', () => {
    const audio = montar()
    act(() => player.tocar(musica(1)))
    Object.defineProperty(audio, 'duration', { configurable: true, value: 221 })
    Object.defineProperty(audio, 'currentTime', { configurable: true, writable: true, value: 84 })
    fireEvent.durationChange(audio)
    fireEvent.timeUpdate(audio)
    const faixa = screen.getByRole('slider', { name: 'Posição na música' })
    expect(faixa).toHaveAttribute('aria-valuetext', '1:24 de 3:41')
  })

  it('setas na posição andam 5 segundos', () => {
    const audio = montar()
    act(() => player.tocar(musica(1)))
    Object.defineProperty(audio, 'duration', { configurable: true, value: 221 })
    Object.defineProperty(audio, 'currentTime', { configurable: true, writable: true, value: 84 })
    fireEvent.durationChange(audio)
    fireEvent.timeUpdate(audio)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Posição na música' }), { key: 'ArrowRight' })
    expect(audio.currentTime).toBe(89)
  })

  it('espaço alterna o player, mas não dentro de um campo de texto', async () => {
    const audio = montar()
    act(() => player.tocar(musica(1)))
    fireEvent.playing(audio)
    await userEvent.click(screen.getByLabelText('Campo'))
    await userEvent.keyboard(' ')
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument()
    ;(document.activeElement as HTMLElement).blur()
    await userEvent.keyboard(' ')
    expect(screen.getByRole('button', { name: 'Tocar' })).toBeInTheDocument()
  })

  it('segurar espaço não alterna repetidamente', () => {
    const audio = montar()
    act(() => player.tocar(musica(1)))
    fireEvent.playing(audio)
    fireEvent.keyDown(window, { code: 'Space', repeat: true })
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument()
  })
})
