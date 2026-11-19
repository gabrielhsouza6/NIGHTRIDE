import type { MusicaResumo } from '../api/tipos'

export type Fila = { itens: MusicaResumo[]; indice: number }

const LIMITE_REINICIAR_SEGUNDOS = 3
const LIMITE_REGISTRO_SEGUNDOS = 30

/** Próxima música da fila, ou null no fim (sem repetição nem aleatório). */
export function proxima(f: Fila): Fila | null {
  if (f.indice + 1 >= f.itens.length) return null
  return { itens: f.itens, indice: f.indice + 1 }
}

/** Passou de 3 s: volta ao início da mesma música. Senão vai para a anterior (no primeiro, reinicia). */
export function anterior(f: Fila, posicaoSegundos: number): { fila: Fila; reiniciar: boolean } {
  if (posicaoSegundos > LIMITE_REINICIAR_SEGUNDOS || f.indice === 0) {
    return { fila: f, reiniciar: true }
  }
  return { fila: { itens: f.itens, indice: f.indice - 1 }, reiniciar: false }
}

/** Registra aos 30 s, ou no fim se a música for mais curta. Duração desconhecida (0) usa 30. */
export function deveRegistrar(posicaoSegundos: number, duracaoSegundos: number, jaRegistrado: boolean): boolean {
  if (jaRegistrado) return false
  const limite = duracaoSegundos > 0 ? Math.min(LIMITE_REGISTRO_SEGUNDOS, duracaoSegundos) : LIMITE_REGISTRO_SEGUNDOS
  return posicaoSegundos >= limite
}
