import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RotaProtegida from './RotaProtegida'

let sessao: { usuario: { nomeExibicao: string } | null; carregando: boolean } = { usuario: null, carregando: false }
vi.mock('./AuthContext', () => ({ useAuth: () => sessao }))

function Entrar() {
  const l = useLocation()
  return <p data-testid="destino">{l.pathname + l.search}</p>
}

function montar(rota: string) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        <Route
          path="/playlists"
          element={
            <RotaProtegida>
              <p>conteúdo protegido</p>
            </RotaProtegida>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('RotaProtegida', () => {
  beforeEach(() => {
    sessao = { usuario: null, carregando: false }
  })

  it('sem sessão redireciona para /entrar guardando a rota de origem', () => {
    montar('/playlists?ordem=nome')
    expect(screen.getByTestId('destino')).toHaveTextContent('/entrar?voltar=%2Fplaylists%3Fordem%3Dnome')
    expect(screen.queryByText('conteúdo protegido')).not.toBeInTheDocument()
  })

  it('com sessão renderiza o filho', () => {
    sessao = { usuario: { nomeExibicao: 'Ana' }, carregando: false }
    montar('/playlists')
    expect(screen.getByText('conteúdo protegido')).toBeInTheDocument()
  })

  it('enquanto confirma a sessão mostra "Carregando…" sem redirecionar', () => {
    sessao = { usuario: null, carregando: true }
    montar('/playlists')
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…')
    expect(screen.queryByTestId('destino')).not.toBeInTheDocument()
  })
})
