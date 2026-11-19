import type { UsuarioResponse } from './tipos'

export type Sessao = { token: string; expiraEm: string; usuario: UsuarioResponse }

const CHAVE = 'sessao'

export function lerSessao(): Sessao | null {
  try {
    const bruto = localStorage.getItem(CHAVE)
    if (!bruto) return null
    const sessao = JSON.parse(bruto) as Sessao
    if (!sessao?.token || !(Date.parse(sessao.expiraEm) > Date.now())) {
      limparSessao()
      return null
    }
    return sessao
  } catch {
    limparSessao()
    return null
  }
}

export function salvarSessao(s: Sessao): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(s))
  } catch {
    // armazenamento indisponível: a sessão vale só até recarregar
  }
}

export function limparSessao(): void {
  try {
    localStorage.removeItem(CHAVE)
  } catch {
    // nada a limpar
  }
}
