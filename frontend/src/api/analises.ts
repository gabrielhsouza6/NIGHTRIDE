import { requisitar } from './cliente'
import type { AnaliseResponse } from './tipos'

/** O servidor tem o modelo instalado? Sem ele, só a marcação à mão. */
export async function analiseDisponivel(): Promise<boolean> {
  const r = await requisitar<{ disponivel: boolean }>('/analises/disponivel')
  return r.disponivel
}

/** Começa a análise de um arquivo novo (multipart) ou do áudio de uma música já publicada. Devolve o id. */
export async function criarAnalise(origem: { audio: File } | { musicaId: number }): Promise<string> {
  if ('audio' in origem) {
    const formData = new FormData()
    formData.append('audio', origem.audio)
    const r = await requisitar<{ id: string }>('/analises', { metodo: 'POST', formData })
    return r.id
  }
  const r = await requisitar<{ id: string }>(`/analises?musicaId=${origem.musicaId}`, { metodo: 'POST' })
  return r.id
}

export function consultarAnalise(id: string): Promise<AnaliseResponse> {
  return requisitar<AnaliseResponse>(`/analises/${id}`)
}

/** Cancela e apaga a análise (204). */
export async function cancelarAnalise(id: string): Promise<void> {
  await requisitar<void>(`/analises/${id}`, { metodo: 'DELETE' })
}
