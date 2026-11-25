import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MusicaResumo, RecomendacaoResponse } from '../api/tipos'
import { PlayerProvider, usePlayer } from './PlayerContext'

const registrarReproducao = vi.fn<(id: number) => Promise<number>>()
const marcarEscutaCompleta = vi.fn<(id: number) => Promise<void>>()
let comSessao = true

vi.mock('../api/musicas', async (original) => ({
  ...(await original<typeof import('../api/musicas')>()),
  registrarReproducao: (id: number) => registrarReproducao(id),
  marcarEscutaCompleta: (id: number) => marcarEscutaCompleta(id),
}))
vi.mock('../api/sessao', () => ({
  lerSessao: () => (comSessao ? { token: 't' } : null),
}))
const recomendarContinuacao = vi.fn<(sementes: number[], excluir: number[], quantidade?: number) => Promise<RecomendacaoResponse>>()
vi.mock('../api/recomendacoes', () => ({
  recomendarContinuacao: (s: number[], e: number[], q?: number) => recomendarContinuacao(s, e, q),
}))

function musica(id: number): MusicaResumo {
  return {
    id,
    titulo: `Música ${id}`,
    artista: 'Artista',
    genero: 'POP',
    duracaoSegundos: 200,
    capaUrl: null,
    origem: 'PUBLICADA',
    favorita: null,
  }
}

const A = musica(1)
const B = musica(2)

let player: ReturnType<typeof usePlayer>

function Espiao() {
  player = usePlayer()
  return null
}

function montar() {
  render(
    <PlayerProvider>
      <Espiao />
    </PlayerProvider>,
  )
  return document.querySelector('audio') as HTMLAudioElement
}

function definirTempo(audio: HTMLAudioElement, atual: number, duracao: number) {
  Object.defineProperty(audio, 'currentTime', { configurable: true, writable: true, value: atual })
  Object.defineProperty(audio, 'duration', { configurable: true, value: duracao })
}

describe('PlayerProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    comSessao = true
    registrarReproducao.mockReset().mockResolvedValue(77)
    marcarEscutaCompleta.mockReset().mockResolvedValue(undefined)
    recomendarContinuacao.mockReset().mockResolvedValue({ musicas: [], externoIndisponivel: false })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('tocar(A, [A, B]) coloca o áudio de A no elemento', () => {
    const audio = montar()
    act(() => player.tocar(A, [A, B]))
    expect(audio.src.endsWith('/api/musicas/1/audio')).toBe(true)
    expect(player.atual?.id).toBe(1)
    expect(player.fila?.itens).toHaveLength(2)
    expect(player.estado).toBe('carregando')
  })

  it('mantém um único <audio>, com preload de metadados', () => {
    montar()
    expect(document.querySelectorAll('audio')).toHaveLength(1)
    expect(document.querySelector('audio')).toHaveAttribute('preload', 'metadata')
  })

  it('erro de áudio mostra a mensagem e, após 3 s, toca a próxima', () => {
    const audio = montar()
    act(() => player.tocar(A, [A, B]))
    fireEvent.error(audio)
    expect(player.estado).toBe('erro')
    expect(player.mensagemErro).toBe('Não foi possível tocar esta música agora.')
    act(() => {
      vi.advanceTimersByTime(2999)
    })
    expect(audio.src.endsWith('/api/musicas/1/audio')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(audio.src.endsWith('/api/musicas/2/audio')).toBe(true)
    expect(player.atual?.id).toBe(2)
  })

  it('erro na última da fila para, sem novo src e sem laço', () => {
    const audio = montar()
    act(() => player.tocar(B, [A, B]))
    const antes = audio.src
    fireEvent.error(audio)
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(player.estado).toBe('parado')
    expect(audio.src).toBe(antes)
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(audio.src).toBe(antes)
  })

  it('tocarDepoisDaFilaAcabarNumaFalhaRecarregaAMusica', () => {
    const audio = montar()
    const srcSetter = vi.spyOn(audio, 'src', 'set')
    act(() => player.tocar(A))
    fireEvent.error(audio)
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(player.estado).toBe('parado')
    srcSetter.mockClear()
    act(() => player.alternar())
    expect(srcSetter).toHaveBeenCalledTimes(1)
    expect(player.estado).toBe('carregando')
  })

  it('play() rejeitado após o erro de carga não esconde o estado de erro', async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(() =>
      Promise.reject(new DOMException('sem suporte', 'NotSupportedError')),
    )
    const audio = montar()
    act(() => player.tocar(A, [A, B]))
    fireEvent.error(audio)
    await act(async () => {
      await Promise.resolve()
    })
    expect(player.estado).toBe('erro')
    expect(player.mensagemErro).toBe('Não foi possível tocar esta música agora.')
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(player.atual?.id).toBe(2)
  })

  it('tocar outra música durante a espera cancela o pulo pendente', () => {
    const C = musica(3)
    const audio = montar()
    act(() => player.tocar(A, [A, B, C]))
    fireEvent.error(audio)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    act(() => player.tocar(C, [A, B, C]))
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(player.atual?.id).toBe(3)
    expect(audio.src.endsWith('/api/musicas/3/audio')).toBe(true)
  })

  it('registra a reprodução uma única vez aos 30 s', () => {
    const audio = montar()
    act(() => player.tocar(A, [A, B]))
    definirTempo(audio, 29, 200)
    fireEvent.timeUpdate(audio)
    expect(registrarReproducao).not.toHaveBeenCalled()
    definirTempo(audio, 30, 200)
    fireEvent.timeUpdate(audio)
    definirTempo(audio, 31, 200)
    fireEvent.timeUpdate(audio)
    definirTempo(audio, 60, 200)
    fireEvent.timeUpdate(audio)
    expect(registrarReproducao).toHaveBeenCalledTimes(1)
    expect(registrarReproducao).toHaveBeenCalledWith(1)
  })

  it('visitante sem sessão ouve mas não registra', () => {
    comSessao = false
    const audio = montar()
    act(() => player.tocar(A))
    definirTempo(audio, 45, 200)
    fireEvent.timeUpdate(audio)
    expect(registrarReproducao).not.toHaveBeenCalled()
  })

  it('falha ao registrar não interrompe a reprodução', async () => {
    registrarReproducao.mockRejectedValue(new Error('rede'))
    const audio = montar()
    act(() => player.tocar(A))
    fireEvent.playing(audio)
    definirTempo(audio, 30, 200)
    await act(async () => {
      fireEvent.timeUpdate(audio)
    })
    expect(player.estado).toBe('tocando')
  })

  it('o fim da música avança para a próxima e, no fim da fila, para', () => {
    const audio = montar()
    act(() => player.tocar(A, [A, B]))
    fireEvent.ended(audio)
    expect(player.atual?.id).toBe(2)
    fireEvent.ended(audio)
    expect(player.estado).toBe('parado')
  })

  it('o evento sessao:saiu pausa e limpa a fila', () => {
    const audio = montar()
    act(() => player.tocar(A, [A, B]))
    act(() => {
      window.dispatchEvent(new Event('sessao:saiu'))
    })
    expect(player.atual).toBeNull()
    expect(player.fila).toBeNull()
    expect(player.estado).toBe('parado')
    expect(audio.getAttribute('src')).toBeNull()
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
  })

  it('tocar uma música fora da lista a coloca na frente da fila', () => {
    montar()
    act(() => player.tocar(A, [B]))
    expect(player.fila?.itens.map((m) => m.id)).toEqual([1, 2])
    expect(player.fila?.indice).toBe(0)
  })

  describe('escuta completa', () => {
    /** Toca de `de` a `ate` em passos de 0,25 s, como o timeupdate do navegador. */
    async function ouvir(audio: HTMLAudioElement, de: number, ate: number, duracao: number) {
      for (let t = de; t <= ate + 1e-9; t += 0.25) {
        definirTempo(audio, t, duracao)
        fireEvent.timeUpdate(audio)
      }
      await act(async () => {})
    }

    it('ouvir90PorCentoMarcaACompletaUmaVez', async () => {
      const audio = montar()
      act(() => player.tocar(A, [A, B]))
      fireEvent.playing(audio)
      await ouvir(audio, 0, 179.75, 200)
      expect(marcarEscutaCompleta).not.toHaveBeenCalled()
      await ouvir(audio, 180, 190, 200)
      expect(marcarEscutaCompleta).toHaveBeenCalledTimes(1)
      expect(marcarEscutaCompleta).toHaveBeenCalledWith(77)
      await ouvir(audio, 190.25, 199, 200)
      expect(marcarEscutaCompleta).toHaveBeenCalledTimes(1)
    })

    it('arrastarAteOFimNaoMarcaCompleta', async () => {
      const audio = montar()
      act(() => player.tocar(A, [A, B]))
      fireEvent.playing(audio)
      await ouvir(audio, 0, 5, 200)
      act(() => player.buscar(190))
      definirTempo(audio, 190, 200)
      await ouvir(audio, 190.25, 199.75, 200)
      fireEvent.ended(audio)
      await act(async () => {})
      expect(marcarEscutaCompleta).not.toHaveBeenCalled()
    })

    it('pausado não conta como ouvido', async () => {
      const audio = montar()
      act(() => player.tocar(A, [A, B]))
      await ouvir(audio, 0, 190, 200)
      expect(marcarEscutaCompleta).not.toHaveBeenCalled()
    })

    it('musicaCurtaRegistraAntesDeMarcar', async () => {
      const audio = montar()
      act(() => player.tocar(A, [A, B]))
      fireEvent.playing(audio)
      await ouvir(audio, 0, 17.75, 20)
      expect(registrarReproducao).not.toHaveBeenCalled()
      await ouvir(audio, 18, 18.25, 20)
      expect(registrarReproducao).toHaveBeenCalledTimes(1)
      expect(marcarEscutaCompleta).toHaveBeenCalledTimes(1)
      expect(marcarEscutaCompleta).toHaveBeenCalledWith(77)
      await ouvir(audio, 18.5, 20, 20)
      fireEvent.ended(audio)
      expect(registrarReproducao).toHaveBeenCalledTimes(1)
    })

    it('carregarDeNovoComecaContagemNova', async () => {
      registrarReproducao.mockResolvedValueOnce(77).mockResolvedValueOnce(88)
      const audio = montar()
      act(() => player.tocar(A))
      fireEvent.playing(audio)
      await ouvir(audio, 0, 185, 200)
      expect(marcarEscutaCompleta).toHaveBeenLastCalledWith(77)
      act(() => player.tocar(A))
      fireEvent.playing(audio)
      await ouvir(audio, 0, 185, 200)
      expect(marcarEscutaCompleta).toHaveBeenCalledTimes(2)
      expect(marcarEscutaCompleta).toHaveBeenLastCalledWith(88)
    })

    it('sem sessão não registra nem marca', async () => {
      comSessao = false
      const audio = montar()
      act(() => player.tocar(A))
      fireEvent.playing(audio)
      await ouvir(audio, 0, 190, 200)
      expect(registrarReproducao).not.toHaveBeenCalled()
      expect(marcarEscutaCompleta).not.toHaveBeenCalled()
    })

    it('falha no registro ou na marcação é silenciosa', async () => {
      registrarReproducao.mockRejectedValue(new Error('rede'))
      const audio = montar()
      act(() => player.tocar(A))
      fireEvent.playing(audio)
      await ouvir(audio, 0, 190, 200)
      expect(marcarEscutaCompleta).not.toHaveBeenCalled()
      expect(player.estado).toBe('tocando')
    })
  })

  describe('fila acabando', () => {
    const C = musica(3)
    const D = musica(4)

    it('quando a última música começa, pede sugestões pelo que tocou e as põe no fim', async () => {
      recomendarContinuacao.mockResolvedValue({ musicas: [C, A, D], externoIndisponivel: false })
      const audio = montar()
      act(() => player.tocar(B, [A, B]))
      fireEvent.playing(audio)
      await act(async () => {})
      expect(recomendarContinuacao).toHaveBeenCalledOnce()
      expect(recomendarContinuacao).toHaveBeenCalledWith([1, 2], [1, 2], 5)
      expect(player.fila?.itens.map((m) => m.id)).toEqual([1, 2, 3, 4])
      expect(player.fila?.sugeridasDesde).toBe(2)
      expect(player.procurandoSugestoes).toBe(false)

      // Ao terminar, segue para a primeira sugestão em vez de parar.
      fireEvent.ended(audio)
      expect(player.atual?.id).toBe(3)
    })

    it('antes da última música não pede nada', () => {
      const audio = montar()
      act(() => player.tocar(A, [A, B]))
      fireEvent.playing(audio)
      expect(recomendarContinuacao).not.toHaveBeenCalled()
    })

    it('sem sessão não pede e a fila acaba como antes', () => {
      comSessao = false
      const audio = montar()
      act(() => player.tocar(A))
      fireEvent.playing(audio)
      expect(recomendarContinuacao).not.toHaveBeenCalled()
      expect(player.procurandoSugestoes).toBe(false)
    })

    it('falha mantém a fila e não pede de novo para a mesma fila', async () => {
      recomendarContinuacao.mockRejectedValue(new Error('fora do ar'))
      const audio = montar()
      act(() => player.tocar(A))
      fireEvent.playing(audio)
      expect(player.procurandoSugestoes).toBe(true)
      await act(async () => {})
      expect(player.fila?.itens.map((m) => m.id)).toEqual([1])
      expect(player.procurandoSugestoes).toBe(false)
      fireEvent.pause(audio)
      fireEvent.playing(audio)
      await act(async () => {})
      expect(recomendarContinuacao).toHaveBeenCalledOnce()
    })
  })
})
