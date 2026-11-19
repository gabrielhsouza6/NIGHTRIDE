import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { eu, entrar as entrarApi, registrar, type DadosCadastro } from '../api/auth'
import { aoExpirarSessao, ErroApi } from '../api/cliente'
import { lerSessao, limparSessao, salvarSessao } from '../api/sessao'
import type { UsuarioResponse } from '../api/tipos'

type AuthValor = {
  usuario: UsuarioResponse | null
  carregando: boolean
  entrar(login: string, senha: string): Promise<void>
  cadastrar(dados: DadosCadastro): Promise<void>
  sair(): void
}

/** A conta foi criada, mas o login automático falhou: o usuário deve entrar manualmente. */
export class ContaCriadaSemLogin extends Error {
  constructor() {
    super('Conta criada. Entre para continuar.')
    this.name = 'ContaCriadaSemLogin'
  }
}

const AuthContext = createContext<AuthValor | null>(null)

function avisarSaida() {
  window.dispatchEvent(new Event('sessao:saiu'))
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioResponse | null>(() => lerSessao()?.usuario ?? null)
  const [carregando, setCarregando] = useState<boolean>(() => lerSessao() !== null)

  // Ao abrir o app com sessão guardada, confirma o usuário no servidor.
  useEffect(() => {
    if (!lerSessao()) return
    let ativo = true
    eu()
      .then((atual) => {
        if (!ativo) return
        const sessao = lerSessao()
        if (sessao) salvarSessao({ ...sessao, usuario: atual })
        setUsuario(atual)
      })
      .catch((e) => {
        if (!ativo) return
        // 401: o cliente já limpou a sessão e avisou o ouvinte. Outros erros (rede, 5xx)
        // são transitórios: mantém o usuário guardado.
        if (e instanceof ErroApi && e.status === 401) {
          limparSessao()
          setUsuario(null)
        }
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [])

  // 401 numa chamada protegida: o cliente já limpou a sessão; aqui só refletimos no estado.
  useEffect(() => {
    aoExpirarSessao(() => {
      setUsuario(null)
      avisarSaida()
    })
    return () => aoExpirarSessao(() => {})
  }, [])

  const entrar = useCallback(async (login: string, senha: string) => {
    const resposta = await entrarApi(login, senha)
    salvarSessao({ token: resposta.token, expiraEm: resposta.expiraEm, usuario: resposta.usuario })
    window.dispatchEvent(new Event('sessao:entrou'))
    setUsuario(resposta.usuario)
  }, [])

  const cadastrar = useCallback(
    async (dados: DadosCadastro) => {
      await registrar(dados)
      try {
        await entrar(dados.username, dados.senha)
      } catch {
        throw new ContaCriadaSemLogin()
      }
    },
    [entrar],
  )

  const sair = useCallback(() => {
    limparSessao()
    setUsuario(null)
    avisarSaida()
  }, [])

  const valor = useMemo(
    () => ({ usuario, carregando, entrar, cadastrar, sair }),
    [usuario, carregando, entrar, cadastrar, sair],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValor {
  const contexto = useContext(AuthContext)
  if (!contexto) throw new Error('useAuth precisa estar dentro de AuthProvider')
  return contexto
}
