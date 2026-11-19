import { lerSessao, limparSessao } from './sessao'
import type { ErroResponse } from './tipos'

export class ErroApi extends Error {
  status: number
  campos: Record<string, string>

  constructor(status: number, mensagem: string, campos: Record<string, string> = {}) {
    super(mensagem)
    this.name = 'ErroApi'
    this.status = status
    this.campos = campos
  }
}

export type OpcoesRequisicao = {
  metodo?: string
  corpo?: unknown
  formData?: FormData
  publico?: boolean
  cabecalhos?: Record<string, string>
}

let ouvinteExpirou: (() => void) | null = null

export function aoExpirarSessao(fn: () => void): void {
  ouvinteExpirou = fn
}

async function enviar(
  caminho: string,
  opcoes: OpcoesRequisicao,
  comToken: boolean,
): Promise<{ resposta: Response; usouToken: boolean }> {
  const cabecalhos: Record<string, string> = { ...opcoes.cabecalhos }
  let corpo: BodyInit | undefined
  if (opcoes.formData) {
    corpo = opcoes.formData
  } else if (opcoes.corpo !== undefined) {
    corpo = JSON.stringify(opcoes.corpo)
    cabecalhos['Content-Type'] = 'application/json'
  }
  const sessao = comToken ? lerSessao() : null
  let usouToken = false
  if (sessao && !cabecalhos.Authorization) {
    cabecalhos.Authorization = `Bearer ${sessao.token}`
    usouToken = true
  }
  const resposta = await fetch(`/api${caminho}`, {
    method: opcoes.metodo ?? 'GET',
    headers: cabecalhos,
    body: corpo,
  })
  return { resposta, usouToken }
}

async function lerErro(resposta: Response): Promise<ErroApi> {
  let mensagem = 'Algo deu errado. Tente de novo.'
  let campos: Record<string, string> = {}
  try {
    const erro = (await resposta.json()) as Partial<ErroResponse>
    if (erro.mensagem) mensagem = erro.mensagem
    if (erro.campos) campos = erro.campos
  } catch {
    // corpo vazio ou não JSON: fica a mensagem padrão
  }
  return new ErroApi(resposta.status, mensagem, campos)
}

export async function requisitar<T>(caminho: string, opcoes: OpcoesRequisicao = {}): Promise<T> {
  const primeira = await enviar(caminho, opcoes, true)
  let resposta = primeira.resposta

  if (resposta.status === 401) {
    if (opcoes.cabecalhos?.Authorization) {
      // credencial própria (login): 401 é senha errada, não sessão vencida
    } else if (opcoes.publico) {
      if (primeira.usouToken) {
        limparSessao()
        resposta = (await enviar(caminho, opcoes, false)).resposta
      }
    } else {
      limparSessao()
      ouvinteExpirou?.()
    }
  }

  if (!resposta.ok) throw await lerErro(resposta)
  if (resposta.status === 204) return undefined as T
  // 2xx sem corpo (ex.: 201 de POST /reproducoes) também resolve para undefined.
  const texto = await resposta.text()
  if (texto.trim() === '') return undefined as T
  return JSON.parse(texto) as T
}
