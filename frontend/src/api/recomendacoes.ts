import { requisitar } from './cliente'
import type { RecomendacaoResponse } from './tipos'

/**
 * Músicas para continuar a fila quando ela acaba (exige sessão).
 * `sementes`: as tocadas, em ordem (a mais recente por último); `excluir`: as que já estão na fila.
 */
export function recomendarContinuacao(sementes: number[], excluir: number[], quantidade = 5): Promise<RecomendacaoResponse> {
  const params = new URLSearchParams()
  params.set('sementes', sementes.join(','))
  params.set('excluir', excluir.join(','))
  params.set('quantidade', String(quantidade))
  return requisitar<RecomendacaoResponse>(`/recomendacoes/continuacao?${params.toString()}`)
}
