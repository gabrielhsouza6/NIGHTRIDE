import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lerSessao, salvarSessao } from '../api/sessao'
import Cadastrar from '../pages/cadastrar/Cadastrar'
import Entrar from '../pages/entrar/Entrar'
import { AuthProvider, useAuth } from './AuthContext'

const usuario = { id: 1, username: 'ana', nomeExibicao: 'Ana', instrumentoPrincipal: null }

function Estado() {
  const { usuario: u, carregando } = useAuth()
  return <p>{carregando ? 'carregando' : u ? `logada:${u.username}` : 'anonima'}</p>
}

function resposta(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status })
}

describe('AuthContext', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    localStorage.clear()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('erro de rede ao restaurar a sessão mantém o usuário guardado', async () => {
    salvarSessao({ token: 't', expiraEm: new Date(Date.now() + 60_000).toISOString(), usuario })
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<AuthProvider><Estado /></AuthProvider>)
    expect(await screen.findByText('logada:ana')).toBeInTheDocument()
    expect(lerSessao()).not.toBeNull()
  })

  it('401 ao restaurar a sessão desloga', async () => {
    salvarSessao({ token: 't', expiraEm: new Date(Date.now() + 60_000).toISOString(), usuario })
    fetchMock.mockResolvedValue(resposta(401, { status: 401, erro: 'x', mensagem: 'Sessão vencida.', campos: null }))
    render(<AuthProvider><Estado /></AuthProvider>)
    expect(await screen.findByText('anonima')).toBeInTheDocument()
    expect(lerSessao()).toBeNull()
  })

  it('cadastro criado mas login automático falho leva a /entrar com aviso', async () => {
    fetchMock
      .mockResolvedValueOnce(resposta(201, usuario))
      .mockResolvedValueOnce(resposta(500, { status: 500, erro: 'x', mensagem: 'Falha.', campos: null }))
    render(
      <MemoryRouter initialEntries={['/cadastrar']}>
        <AuthProvider>
          <Routes>
            <Route path="/cadastrar" element={<Cadastrar />} />
            <Route path="/entrar" element={<Entrar />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    await userEvent.type(await screen.findByLabelText('Nome'), 'Ana')
    await userEvent.type(screen.getByLabelText('Nome de usuário'), 'ana')
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha1234')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument())
    expect(screen.getByRole('status')).toHaveTextContent('Conta criada. Entre para continuar.')
  })
})
