import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lerDuracao } from './lerDuracao'

let audio: HTMLAudioElement

beforeEach(() => {
  vi.useFakeTimers()
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  const criar = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    const el = criar(tag)
    if (tag === 'audio') audio = el as HTMLAudioElement
    return el
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const arquivo = () => new File(['x'], 'a.mp3', { type: 'audio/mpeg' })

describe('lerDuracao', () => {
  it('resolve com a duração arredondada e revoga a URL', async () => {
    const promessa = lerDuracao(arquivo())
    Object.defineProperty(audio, 'duration', { value: 200.6, configurable: true })
    audio.onloadedmetadata?.(new Event('loadedmetadata'))
    await expect(promessa).resolves.toBe(201)
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)
  })

  it('duração menor que 0,5 s resolve com 1', async () => {
    const promessa = lerDuracao(arquivo())
    Object.defineProperty(audio, 'duration', { value: 0.3, configurable: true })
    audio.onloadedmetadata?.(new Event('loadedmetadata'))
    await expect(promessa).resolves.toBe(1)
  })

  it.each([0, NaN])('duração %s continua rejeitando', async (d) => {
    const promessa = lerDuracao(arquivo())
    Object.defineProperty(audio, 'duration', { value: d, configurable: true })
    audio.onloadedmetadata?.(new Event('loadedmetadata'))
    await expect(promessa).rejects.toThrow()
  })

  it('rejeita no erro e revoga a URL', async () => {
    const promessa = lerDuracao(arquivo())
    audio.onerror?.(new Event('error'))
    await expect(promessa).rejects.toThrow()
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)
  })

  it('rejeita depois de 10 s sem resposta e revoga a URL uma só vez', async () => {
    const promessa = lerDuracao(arquivo())
    const rejeicao = expect(promessa).rejects.toThrow('tempo esgotado')
    vi.advanceTimersByTime(10_000)
    await rejeicao
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)
    audio.onerror?.(new Event('error'))
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)
  })
})
