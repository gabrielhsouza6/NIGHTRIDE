import { beforeEach, describe, expect, it } from 'vitest'
import { lerSessao, limparSessao, salvarSessao, type Sessao } from './sessao'

const usuario = { id: 1, username: 'ana', nomeExibicao: 'Ana', instrumentoPrincipal: null }

function sessaoEm(deslocamentoMs: number): Sessao {
  return { token: 't', expiraEm: new Date(Date.now() + deslocamentoMs).toISOString(), usuario }
}

describe('sessao', () => {
  beforeEach(() => localStorage.clear())

  it('sessão vencida devolve null e esvazia o localStorage', () => {
    salvarSessao(sessaoEm(-1000))
    expect(lerSessao()).toBeNull()
    expect(localStorage.getItem('sessao')).toBeNull()
  })

  it('sessão válida é devolvida', () => {
    const s = sessaoEm(60_000)
    salvarSessao(s)
    expect(lerSessao()).toEqual(s)
  })

  it('JSON corrompido devolve null', () => {
    localStorage.setItem('sessao', '{quebrado')
    expect(lerSessao()).toBeNull()
  })

  it('limparSessao remove a chave', () => {
    salvarSessao(sessaoEm(60_000))
    limparSessao()
    expect(localStorage.getItem('sessao')).toBeNull()
  })
})
