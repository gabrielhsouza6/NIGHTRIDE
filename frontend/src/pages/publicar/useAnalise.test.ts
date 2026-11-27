import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cancelarAnalise, consultarAnalise, criarAnalise } from '../../api/analises'
import { ErroApi } from '../../api/cliente'
import type { AnaliseResponse } from '../../api/tipos'
import { useAnalise } from './useAnalise'

vi.mock('../../api/analises', () => ({
  analiseDisponivel: vi.fn(),
  criarAnalise: vi.fn(),
  consultarAnalise: vi.fn(),
  cancelarAnalise: vi.fn(),
}))

function resposta(extra: Partial<AnaliseResponse>): AnaliseResponse {
  return {
    estado: 'OUVINDO',
    posicaoNaFila: 0,
    progresso: 0.5,
    segundosOuvidos: 10,
    duracao: 20,
    palavras: [],
    idioma: null,
    mensagemErro: null,
    ...extra,
  }
}

const passar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('useAnalise', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(cancelarAnalise).mockResolvedValue(undefined)
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  it('sem origem fica em sem-audio', () => {
    const { result } = renderHook(() => useAnalise(null))
    expect(result.current.estado).toEqual({ fase: 'sem-audio' })
    expect(criarAnalise).not.toHaveBeenCalled()
  })

  it('cria, consulta a cada segundo e para na PRONTA', async () => {
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise)
      .mockResolvedValueOnce(resposta({ estado: 'NA_FILA', posicaoNaFila: 1 }))
      .mockResolvedValueOnce(resposta({ progresso: 0.4, segundosOuvidos: 8, duracao: 20 }))
      .mockResolvedValue(resposta({ estado: 'PRONTA', progresso: 1, palavras: [{ texto: 'oi', inicio: 1, fim: 2 }] }))
    const arquivo = new File(['abc'], 'a.mp3')
    const { result } = renderHook(() => useAnalise({ audio: arquivo }))
    expect(result.current.estado).toEqual({ fase: 'enviando', bytes: 3 })

    await passar(0)
    expect(result.current.estado).toEqual({ fase: 'na-fila', posicao: 1 })
    await passar(1000)
    expect(result.current.estado).toMatchObject({ fase: 'ouvindo', progresso: 0.4, segundos: 8, duracao: 20 })
    await passar(1000)
    expect(result.current.estado).toMatchObject({ fase: 'pronta', palavras: [{ texto: 'oi' }] })
    const chamadas = vi.mocked(consultarAnalise).mock.calls.length
    await passar(5000)
    expect(vi.mocked(consultarAnalise).mock.calls.length).toBe(chamadas)
  })

  it('erro da análise vira fase erro e para de consultar', async () => {
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockResolvedValue(resposta({ estado: 'ERRO', mensagemErro: 'Falhou ao ouvir.' }))
    const { result } = renderHook(() => useAnalise({ musicaId: 7 }))
    await passar(0)
    expect(result.current.estado).toEqual({ fase: 'erro', mensagem: 'Falhou ao ouvir.' })
    await passar(3000)
    expect(consultarAnalise).toHaveBeenCalledTimes(1)
  })

  it('trocar a origem cancela a anterior e ignora a resposta atrasada dela', async () => {
    vi.mocked(criarAnalise).mockResolvedValueOnce('velha').mockResolvedValueOnce('nova')
    let atrasada: (r: AnaliseResponse) => void = () => {}
    vi.mocked(consultarAnalise).mockImplementation((id) =>
      id === 'velha'
        ? new Promise<AnaliseResponse>((r) => {
            atrasada = r
          })
        : Promise.resolve(resposta({ estado: 'NA_FILA', posicaoNaFila: 2 })),
    )
    const { result, rerender } = renderHook(({ id }) => useAnalise({ musicaId: id }), { initialProps: { id: 1 } })
    await passar(0)
    expect(consultarAnalise).toHaveBeenCalledWith('velha')

    rerender({ id: 2 })
    expect(cancelarAnalise).toHaveBeenCalledWith('velha')
    await passar(0)
    expect(result.current.estado).toEqual({ fase: 'na-fila', posicao: 2 })

    await act(async () => {
      atrasada(resposta({ estado: 'PRONTA', palavras: [{ texto: 'velha', inicio: 0, fim: 1 }] }))
    })
    expect(result.current.estado).toEqual({ fase: 'na-fila', posicao: 2 })
  })

  it('cancela ao desmontar, mesmo se a criação ainda não voltou', async () => {
    let criada: (id: string) => void = () => {}
    vi.mocked(criarAnalise).mockReturnValue(
      new Promise<string>((r) => {
        criada = r
      }),
    )
    const { unmount } = renderHook(() => useAnalise({ musicaId: 1 }))
    unmount()
    await act(async () => {
      criada('tarde')
    })
    expect(cancelarAnalise).toHaveBeenCalledWith('tarde')
    expect(consultarAnalise).not.toHaveBeenCalled()
  })

  it('tentarDeNovo recria a análise depois de um erro de criação', async () => {
    vi.mocked(criarAnalise).mockRejectedValueOnce(new Error('rede')).mockResolvedValueOnce('b')
    vi.mocked(consultarAnalise).mockResolvedValue(resposta({ estado: 'NA_FILA', posicaoNaFila: 0 }))
    const { result } = renderHook(() => useAnalise({ musicaId: 1 }))
    await passar(0)
    expect(result.current.estado.fase).toBe('erro')
    await act(async () => result.current.tentarDeNovo())
    await passar(0)
    expect(result.current.estado.fase).toBe('na-fila')
  })

  it('tolera três falhas seguidas de consulta e se recupera', async () => {
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise)
      .mockRejectedValueOnce(new TypeError('rede'))
      .mockRejectedValueOnce(new ErroApi(503, 'Fora do ar.'))
      .mockRejectedValueOnce(new TypeError('rede'))
      .mockResolvedValue(resposta({ estado: 'NA_FILA', posicaoNaFila: 0 }))
    const { result } = renderHook(() => useAnalise({ musicaId: 1 }))
    await passar(0)
    await passar(1000)
    await passar(1000)
    expect(result.current.estado.fase).toBe('enviando')
    await passar(1000)
    expect(result.current.estado.fase).toBe('na-fila')
  })

  it('a quarta falha seguida vira erro', async () => {
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockRejectedValue(new ErroApi(500, 'Falhou.'))
    const { result } = renderHook(() => useAnalise({ musicaId: 1 }))
    await passar(0)
    await passar(3000)
    expect(result.current.estado).toEqual({ fase: 'erro', mensagem: 'Falhou.' })
    expect(consultarAnalise).toHaveBeenCalledTimes(4)
  })

  it('404 na consulta vira erro na hora', async () => {
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockRejectedValue(new ErroApi(404, 'Análise não encontrada.'))
    const { result } = renderHook(() => useAnalise({ musicaId: 1 }))
    await passar(0)
    expect(result.current.estado).toEqual({ fase: 'erro', mensagem: 'Análise não encontrada.' })
    expect(consultarAnalise).toHaveBeenCalledTimes(1)
  })

  it('voltar à mesma origem depois de pronta reusa as palavras, sem criar outra análise', async () => {
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockResolvedValue(
      resposta({ estado: 'PRONTA', progresso: 1, palavras: [{ texto: 'oi', inicio: 1, fim: 2 }] }),
    )
    const arquivo = new File(['abc'], 'a.mp3')
    const { result, rerender } = renderHook(({ o }) => useAnalise(o), {
      initialProps: { o: { audio: arquivo } as { audio: File } | null },
    })
    await passar(0)
    expect(result.current.estado.fase).toBe('pronta')
    rerender({ o: null })
    expect(result.current.estado).toEqual({ fase: 'sem-audio' })
    rerender({ o: { audio: arquivo } })
    expect(result.current.estado).toMatchObject({ fase: 'pronta', palavras: [{ texto: 'oi' }] })
    expect(criarAnalise).toHaveBeenCalledTimes(1)

    rerender({ o: { audio: new File(['outro'], 'b.mp3') } })
    await passar(0)
    expect(criarAnalise).toHaveBeenCalledTimes(2)
  })
})
