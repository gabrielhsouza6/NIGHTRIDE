/** Um verso com o segundo em que começa a ser cantado. Texto vazio é uma pausa (trecho instrumental). */
export type Verso = { tempo: number; texto: string }

const MARCA_TEMPO = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g
const SO_MARCAS = /^(\s*\[[^\]]*\])+/

/**
 * Lê uma letra no formato LRC ("[01:23.45] verso"). Uma linha pode ter vários tempos ("[00:12.00][00:45.00] refrão");
 * marcas de metadados ("[ar:Artista]") e linhas sem tempo são ignoradas. Devolve os versos em ordem de tempo.
 */
export function lerLrc(lrc: string): Verso[] {
  const versos: Verso[] = []
  for (const linha of lrc.split(/\r?\n/)) {
    const prefixo = linha.match(SO_MARCAS)?.[0]
    if (!prefixo) continue
    const texto = linha.slice(prefixo.length).trim()
    for (const marca of prefixo.matchAll(MARCA_TEMPO)) {
      const minutos = Number(marca[1])
      const segundos = Number(marca[2].replace(':', '.'))
      if (Number.isFinite(minutos) && Number.isFinite(segundos)) versos.push({ tempo: minutos * 60 + segundos, texto })
    }
  }
  return versos.sort((a, b) => a.tempo - b.tempo)
}

/** Índice do verso sendo cantado na posição (s), ou -1 antes do primeiro. Busca binária: a letra pode ser longa. */
export function versoNaPosicao(versos: Verso[], posicao: number): number {
  let baixo = 0
  let alto = versos.length - 1
  let achado = -1
  while (baixo <= alto) {
    const meio = (baixo + alto) >> 1
    if (versos[meio].tempo <= posicao) {
      achado = meio
      baixo = meio + 1
    } else {
      alto = meio - 1
    }
  }
  return achado
}
