import { requisitar } from './cliente'
import type { PainelResponse } from './tipos'

/** Os minutos ouvidos só são contados a partir desta data. */
export const INICIO_MINUTOS = '25/11/2026'

export function obterPainel(): Promise<PainelResponse> {
  return requisitar<PainelResponse>('/painel')
}

export async function definirNoPainel(musicaId: number, noPainel: boolean): Promise<void> {
  await requisitar<void>(`/painel/musicas/${musicaId}`, { metodo: 'PUT', corpo: { noPainel } })
}
