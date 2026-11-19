import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { entrar } from './auth'
import { aoExpirarSessao, ErroApi, requisitar } from './cliente'
import { lerSessao, salvarSessao } from './sessao'

const usuario = { id: 1, username: 'ana', nomeExibicao: 'Ana', instrumentoPrincipal: null }

function json(status: number, corpo?: unknown): Response {
  return new Response(corpo === undefined ? null : JSON.stringify(corpo), { status })
}

function cabecalho(chamada: unknown[], nome: string): string | undefined {
  const h = (chamada[1] as RequestInit).headers as Record<string, string> | undefined
  return h?.[nome]
}

describe('cliente', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    localStorage.clear()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    salvarSessao({ token: 'abc', expiraEm: new Date(Date.now() + 60_000).toISOString(), usuario })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    aoExpirarSessao(() => {})
  })

  it('envia Bearer quando há sessão válida e prefixa /api', async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }))
    await requisitar('/auth/eu')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/eu')
    expect(cabecalho(fetchMock.mock.calls[0], 'Authorization')).toBe('Bearer abc')
  })

  it('201 sem corpo devolve undefined', async () => {
    fetchMock.mockResolvedValue(json(201))
    await expect(requisitar('/x', { metodo: 'POST' })).resolves.toBeUndefined()
  })

  it('204 devolve undefined', async () => {
    fetchMock.mockResolvedValue(json(204))
    await expect(requisitar('/x', { metodo: 'DELETE' })).resolves.toBeUndefined()
  })

  it('401 em chamada pública repete uma vez sem token e limpa a sessão', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { status: 401, erro: 'x', mensagem: 'm', campos: null }))
    fetchMock.mockResolvedValueOnce(json(200, { itens: [] }))
    const r = await requisitar('/musicas', { publico: true })
    expect(r).toEqual({ itens: [] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(cabecalho(fetchMock.mock.calls[0], 'Authorization')).toBe('Bearer abc')
    expect(cabecalho(fetchMock.mock.calls[1], 'Authorization')).toBeUndefined()
    expect(lerSessao()).toBeNull()
  })

  it('duas chamadas públicas simultâneas com 401 repetem as duas sem token', async () => {
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>
      if (h.Authorization) return json(401, { status: 401, erro: 'x', mensagem: 'm', campos: null })
      return json(200, { itens: [] })
    })
    const [a, b] = await Promise.all([
      requisitar('/musicas', { publico: true }),
      requisitar('/musicas/populares', { publico: true }),
    ])
    expect(a).toEqual({ itens: [] })
    expect(b).toEqual({ itens: [] })
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('401 em chamada protegida chama o ouvinte uma vez e lança ErroApi', async () => {
    const ouvinte = vi.fn()
    aoExpirarSessao(ouvinte)
    fetchMock.mockResolvedValue(json(401, { status: 401, erro: 'x', mensagem: 'Sessão vencida.', campos: null }))
    await expect(requisitar('/playlists')).rejects.toMatchObject({ status: 401, message: 'Sessão vencida.' })
    expect(ouvinte).toHaveBeenCalledTimes(1)
    expect(lerSessao()).toBeNull()
  })

  it('409 com campos vira ErroApi com campos.username', async () => {
    fetchMock.mockResolvedValue(
      json(409, {
        status: 409,
        erro: 'Conflict',
        mensagem: 'Conflito',
        campos: { username: 'Este nome de usuário já está em uso.' },
      }),
    )
    const erro = (await requisitar('/auth/registrar', { metodo: 'POST', corpo: {}, publico: true }).catch((e) => e)) as ErroApi
    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro.campos.username).toBe('Este nome de usuário já está em uso.')
  })

  it('auth.entrar monta Basic com login:senha em UTF-8', async () => {
    fetchMock.mockResolvedValue(json(200, { token: 't', expiraEm: 'x', usuario }))
    await entrar('joão', 'senha123')
    const auth = cabecalho(fetchMock.mock.calls[0], 'Authorization')!
    expect(auth.startsWith('Basic ')).toBe(true)
    const bytes = Uint8Array.from(atob(auth.slice(6)), (c) => c.charCodeAt(0))
    expect(new TextDecoder().decode(bytes)).toBe('joão:senha123')
  })

  it('senha errada no login (401) não chama o ouvinte nem repete', async () => {
    const ouvinte = vi.fn()
    aoExpirarSessao(ouvinte)
    fetchMock.mockResolvedValue(
      json(401, { status: 401, erro: 'x', mensagem: 'Usuário ou senha incorretos.', campos: null }),
    )
    await expect(entrar('ana', 'errada')).rejects.toMatchObject({ message: 'Usuário ou senha incorretos.' })
    expect(ouvinte).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
