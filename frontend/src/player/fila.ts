import type { MusicaResumo } from '../api/tipos'

/**
 * A fila de quem toca. `sugeridasDesde`: índice a partir do qual as músicas foram acrescentadas pela recomendação
 * (a fila acabou e continuou com sugestões); ausente enquanto a fila é só a que o ouvinte escolheu.
 */
export type Fila = { itens: MusicaResumo[]; indice: number; sugeridasDesde?: number }

const LIMITE_REINICIAR_SEGUNDOS = 3
const LIMITE_REGISTRO_SEGUNDOS = 30

/** Próxima música da fila, ou null no fim (sem repetição nem aleatório). */
export function proxima(f: Fila): Fila | null {
  if (f.indice + 1 >= f.itens.length) return null
  return { ...f, indice: f.indice + 1 }
}

/** Passou de 3 s: volta ao início da mesma música. Senão vai para a anterior (no primeiro, reinicia). */
export function anterior(f: Fila, posicaoSegundos: number): { fila: Fila; reiniciar: boolean } {
  if (posicaoSegundos > LIMITE_REINICIAR_SEGUNDOS || f.indice === 0) {
    return { fila: f, reiniciar: true }
  }
  return { fila: { ...f, indice: f.indice - 1 }, reiniciar: false }
}

/** Fila com as sugestões no fim (sem repetir o que já está nela). Marca onde as sugestões começam. */
export function continuarCom(f: Fila, sugestoes: MusicaResumo[]): Fila {
  const presentes = new Set(f.itens.map((m) => m.id))
  const novas = sugestoes.filter((m) => !presentes.has(m.id))
  if (novas.length === 0) return f
  return { ...f, itens: [...f.itens, ...novas], sugeridasDesde: f.sugeridasDesde ?? f.itens.length }
}

/** Registra aos 30 s, ou no fim se a música for mais curta. Duração desconhecida (0) usa 30. */
export function deveRegistrar(posicaoSegundos: number, duracaoSegundos: number, jaRegistrado: boolean): boolean {
  if (jaRegistrado) return false
  const limite = duracaoSegundos > 0 ? Math.min(LIMITE_REGISTRO_SEGUNDOS, duracaoSegundos) : LIMITE_REGISTRO_SEGUNDOS
  return posicaoSegundos >= limite
}
