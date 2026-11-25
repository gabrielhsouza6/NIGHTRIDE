/**
 * Cada tela é um lugar do ônibus. Da frente para o fundo:
 *   mapa (Buscar, o mapa da linha acima da porta) → banco (Início e página da música, sentado na janela)
 *   → janela (tocando agora: só a janela) → bagageiro (Favoritas, Playlists) → fundão (Publicar).
 * O ponto é fora do ônibus (Entrar, Cadastrar).
 */
export type Lugar = 'ponto' | 'mapa' | 'banco' | 'janela' | 'bagageiro' | 'fundao'

/** Posição no corredor, da frente (0) para o fundo. O ponto fica antes da porta. */
const POSICAO: Record<Lugar, number> = { ponto: -1, mapa: 0, banco: 1, janela: 1, bagageiro: 2, fundao: 3 }

export function lugarDaRota(caminho: string): Lugar {
  if (caminho === '/entrar' || caminho === '/cadastrar') return 'ponto'
  if (caminho === '/tocando') return 'janela'
  if (caminho === '/buscar' || caminho.startsWith('/buscar/')) return 'mapa'
  if (caminho === '/favoritos' || caminho === '/playlists' || caminho.startsWith('/playlist/')) return 'bagageiro'
  if (caminho === '/publicar' || caminho === '/painel' || caminho.endsWith('/editar')) return 'fundao'
  return 'banco'
}

/** O item do corredor que representa a rota: a página de uma playlist marca "Playlists". Null quando a rota não tem item próprio. */
export function itemDaRota(caminho: string): string | null {
  if (caminho.startsWith('/buscar/playlist/')) return '/buscar'
  if (caminho === '/playlists' || caminho.startsWith('/playlist/')) return '/playlists'
  return null
}

export type Sentido = 'frente' | 'fundo'

/** Para que lado o passageiro anda ao ir de um lugar a outro; null quando fica no mesmo trecho do corredor. */
export function sentido(de: Lugar, para: Lugar): Sentido | null {
  const d = POSICAO[para] - POSICAO[de]
  if (d === 0) return null
  return d > 0 ? 'fundo' : 'frente'
}

/**
 * Marca no <html> o sentido da caminhada, lido pelo CSS da transição de tela (view transition).
 * Chamado no clique, antes da navegação.
 */
export function marcarSentido(de: Lugar, para: Lugar): void {
  const s = sentido(de, para)
  if (s) document.documentElement.dataset.sentido = s
  else delete document.documentElement.dataset.sentido
}
