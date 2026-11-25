/** Quanto da música a pessoa realmente ouviu (e não só por onde o cursor passou). */
export type Escuta = { ouvidos: number; ultima: number | null }

/** Maior avanço entre duas atualizações de tempo que ainda conta como ouvir (acima disso foi um salto). */
const AVANCO_MAXIMO_SEGUNDOS = 2
/** Fração da duração que torna a escuta completa. */
const FRACAO_COMPLETA = 0.9

export function escutaNova(): Escuta {
  return { ouvidos: 0, ultima: null }
}

export function avancarEscuta(e: Escuta, posicao: number): Escuta {
  const delta = e.ultima === null ? 0 : posicao - e.ultima
  const soma = delta > 0 && delta <= AVANCO_MAXIMO_SEGUNDOS ? delta : 0
  return { ouvidos: e.ouvidos + soma, ultima: posicao }
}

/** Salto (busca): o próximo avanço não soma nada, porque não há como saber de onde se veio. */
export function saltarEscuta(e: Escuta): Escuta {
  return { ouvidos: e.ouvidos, ultima: null }
}

export function escutaCompleta(e: Escuta, duracao: number): boolean {
  return duracao > 0 && e.ouvidos >= FRACAO_COMPLETA * duracao
}
