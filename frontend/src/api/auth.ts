import { requisitar } from './cliente'
import type { LoginResponse, UsuarioResponse } from './tipos'

export type DadosCadastro = { nomeExibicao: string; username: string; email: string; senha: string }

function basic(login: string, senha: string): string {
  const bytes = new TextEncoder().encode(`${login}:${senha}`)
  let binario = ''
  bytes.forEach((b) => {
    binario += String.fromCharCode(b)
  })
  return `Basic ${btoa(binario)}`
}

export function registrar(dados: DadosCadastro): Promise<UsuarioResponse> {
  return requisitar<UsuarioResponse>('/auth/registrar', { metodo: 'POST', corpo: dados, publico: true })
}

export function entrar(login: string, senha: string): Promise<LoginResponse> {
  return requisitar<LoginResponse>('/auth/login', {
    metodo: 'POST',
    publico: true,
    cabecalhos: { Authorization: basic(login, senha) },
  })
}

export function eu(): Promise<UsuarioResponse> {
  return requisitar<UsuarioResponse>('/auth/eu')
}
