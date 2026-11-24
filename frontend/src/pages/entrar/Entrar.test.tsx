import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext'
import Entrar from './Entrar'

const tocar = vi.fn()
const descartar = vi.fn()
vi.mock('../../cena/somPartida', () => ({ prepararPartida: () => ({ tocar, descartar }) }))

function montar() {
  return render(
    <MemoryRouter initialEntries={['/entrar']}>
      <AuthProvider>
        <Routes>
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/" element={<p>início</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('Entrar', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    localStorage.clear()
    fetchMock.mockReset()
    tocar.mockReset()
    descartar.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('campos têm rótulo acessível', async () => {
    montar()
    expect(await screen.findByLabelText('Usuário ou e-mail')).toBeInTheDocument()
    expect(screen.getByLabelText('Senha')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Criar conta' })).toBeInTheDocument()
  })

  it('401 mostra a mensagem da API no topo do formulário', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ status: 401, erro: 'Unauthorized', mensagem: 'Usuário ou senha incorretos.', campos: null }),
        { status: 401 },
      ),
    )
    montar()
    await userEvent.type(await screen.findByLabelText('Usuário ou e-mail'), 'ana')
    await userEvent.type(screen.getByLabelText('Senha'), 'errada123')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuário ou senha incorretos.')
    // Senha errada: o ônibus não dá a partida.
    expect(descartar).toHaveBeenCalledOnce()
    expect(tocar).not.toHaveBeenCalled()
  })

  it('envio vazio move o foco para o primeiro campo inválido', async () => {
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    const campo = screen.getByLabelText('Usuário ou e-mail')
    expect(campo).toHaveFocus()
    expect(campo).toHaveAccessibleDescription('Informe seu usuário ou e-mail.')
  })

  it('erro do servidor leva o foco ao alerta do topo', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: 401, erro: 'x', mensagem: 'Usuário ou senha incorretos.', campos: null }), { status: 401 }),
    )
    montar()
    await userEvent.type(await screen.findByLabelText('Usuário ou e-mail'), 'ana')
    await userEvent.type(screen.getByLabelText('Senha'), 'errada123')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveFocus()
  })

  it('login certo leva para a página inicial', async () => {
    const usuario = { id: 1, username: 'ana', nomeExibicao: 'Ana', instrumentoPrincipal: null }
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ token: 't', expiraEm: new Date(Date.now() + 60_000).toISOString(), usuario }),
        { status: 200 },
      ),
    )
    montar()
    await userEvent.type(await screen.findByLabelText('Usuário ou e-mail'), 'ana')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha1234')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('início')).toBeInTheDocument()
    // Entrou: o ônibus dá a partida.
    expect(tocar).toHaveBeenCalledOnce()
    expect(descartar).not.toHaveBeenCalled()
  })
})
