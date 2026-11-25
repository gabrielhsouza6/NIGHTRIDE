import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { entrar, registrar } from '../../api/auth'
import { ErroApi } from '../../api/cliente'
import { AuthProvider } from '../../auth/AuthContext'
import Cadastrar from './Cadastrar'

vi.mock('../../api/auth', () => ({ eu: vi.fn(), entrar: vi.fn(), registrar: vi.fn() }))

function Entrar() {
  const l = useLocation()
  const aviso = (l.state as { aviso?: string } | null)?.aviso
  return (
    <>
      <p data-testid="destino">{l.pathname + l.search}</p>
      <p>{aviso}</p>
    </>
  )
}

function montar(rota = '/cadastrar') {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <AuthProvider>
        <Routes>
          <Route path="/cadastrar" element={<Cadastrar />} />
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/" element={<p>início</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function preencher() {
  await userEvent.type(await screen.findByLabelText('Nome'), 'Ana Lima')
  await userEvent.type(screen.getByLabelText('Nome de usuário'), 'ana')
  await userEvent.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
  await userEvent.type(screen.getByLabelText('Senha'), 'senha1234')
  await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
}

describe('Cadastrar', () => {
  beforeEach(() => {
    localStorage.clear()
    // jsdom não tem canvas (a Placa desenha nele): devolve null para silenciar o aviso.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.mocked(registrar).mockReset()
    vi.mocked(entrar).mockReset()
  })

  it('campos vazios: mensagens em cada campo e foco no primeiro inválido', async () => {
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Criar conta' }))

    const nome = screen.getByLabelText('Nome')
    expect(nome).toHaveFocus()
    expect(nome).toHaveAccessibleDescription('Informe seu nome.')
    expect(screen.getByLabelText('Nome de usuário')).toHaveAccessibleDescription(
      expect.stringContaining('Escolha um nome de usuário.'),
    )
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription('Informe seu e-mail.')
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(expect.stringContaining('Escolha uma senha.'))
    expect(registrar).not.toHaveBeenCalled()
  })

  it('409 de username mostra o erro no campo e leva o foco a ele', async () => {
    vi.mocked(registrar).mockRejectedValue(new ErroApi(409, 'Conflito', { username: 'Nome de usuário já está em uso.' }))
    montar()
    await preencher()

    const campo = await screen.findByLabelText('Nome de usuário')
    await waitFor(() => expect(campo).toHaveAttribute('aria-invalid', 'true'))
    expect(campo).toHaveAccessibleDescription(expect.stringContaining('Nome de usuário já está em uso.'))
    await waitFor(() => expect(campo).toHaveFocus())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('conta criada mas login falho leva a /entrar com o aviso', async () => {
    vi.mocked(registrar).mockResolvedValue(undefined as never)
    vi.mocked(entrar).mockRejectedValue(new Error('falhou'))
    montar()
    await preencher()

    expect(await screen.findByTestId('destino')).toHaveTextContent('/entrar')
    expect(screen.getByText('Conta criada. Entre para continuar.')).toBeInTheDocument()
  })

  it('conta criada mas login falho preserva o ?voltar= ao ir para /entrar', async () => {
    vi.mocked(registrar).mockResolvedValue(undefined as never)
    vi.mocked(entrar).mockRejectedValue(new Error('falhou'))
    montar('/cadastrar?voltar=/musica/7')
    await preencher()

    expect(await screen.findByTestId('destino')).toHaveTextContent('/entrar?voltar=%2Fmusica%2F7')
  })
})
