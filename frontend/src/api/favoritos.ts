import { requisitar } from './cliente'
import type { MusicaResumo, Pagina } from './tipos'

export async function favoritar(id: number): Promise<void> {
  await requisitar<void>(`/favoritos/${id}`, { metodo: 'PUT' })
}

export async function desfavoritar(id: number): Promise<void> {
  await requisitar<void>(`/favoritos/${id}`, { metodo: 'DELETE' })
}

export function listarFavoritas(page = 0): Promise<Pagina<MusicaResumo>> {
  const params = new URLSearchParams()
  if (page > 0) params.set('page', String(page))
  const consulta = params.toString()
  return requisitar<Pagina<MusicaResumo>>(`/favoritos${consulta ? `?${consulta}` : ''}`)
}
