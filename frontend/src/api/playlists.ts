import { requisitar } from './cliente'
import type { Pagina, PlaylistDetalhe, PlaylistItemResponse, PlaylistResumo } from './tipos'

export function buscarPlaylistsPublicas(q: string, page = 0): Promise<Pagina<PlaylistResumo>> {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (page > 0) params.set('page', String(page))
  const consulta = params.toString()
  return requisitar<Pagina<PlaylistResumo>>(`/playlists/busca${consulta ? `?${consulta}` : ''}`)
}

export function minhasPlaylists(): Promise<PlaylistResumo[]> {
  return requisitar<PlaylistResumo[]>('/playlists/minhas')
}

export function criarPlaylist(d: { nome: string; descricao?: string; publica?: boolean }): Promise<PlaylistDetalhe> {
  return requisitar<PlaylistDetalhe>('/playlists', { metodo: 'POST', corpo: d })
}

export function adicionarMusica(playlistId: number, musicaId: number): Promise<PlaylistItemResponse> {
  return requisitar<PlaylistItemResponse>(`/playlists/${playlistId}/musicas`, { metodo: 'POST', corpo: { musicaId } })
}

export function obterPlaylist(id: number): Promise<PlaylistDetalhe> {
  return requisitar<PlaylistDetalhe>(`/playlists/${id}`)
}

export function editarPlaylist(
  id: number,
  d: { nome: string; descricao?: string; publica: boolean },
): Promise<PlaylistDetalhe> {
  return requisitar<PlaylistDetalhe>(`/playlists/${id}`, { metodo: 'PUT', corpo: d })
}

export async function apagarPlaylist(id: number): Promise<void> {
  await requisitar<void>(`/playlists/${id}`, { metodo: 'DELETE' })
}

export async function removerItem(id: number, itemId: number): Promise<void> {
  await requisitar<void>(`/playlists/${id}/itens/${itemId}`, { metodo: 'DELETE' })
}

export function reordenar(id: number, itemIds: number[]): Promise<PlaylistDetalhe> {
  return requisitar<PlaylistDetalhe>(`/playlists/${id}/ordem`, { metodo: 'PUT', corpo: { itemIds } })
}

export function playlistsFavoritas(): Promise<PlaylistResumo[]> {
  return requisitar<PlaylistResumo[]>('/playlists/favoritas')
}

export async function favoritarPlaylist(id: number): Promise<void> {
  await requisitar<void>(`/playlists/${id}/favorita`, { metodo: 'PUT' })
}

export async function desfavoritarPlaylist(id: number): Promise<void> {
  await requisitar<void>(`/playlists/${id}/favorita`, { metodo: 'DELETE' })
}
