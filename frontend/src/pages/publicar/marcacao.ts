import { alinharLetra, type PalavraOuvida, type VersoAlinhado } from './alinharLetra'

/** Uma palavra da letra; `verso` é o índice da linha não vazia em que ela está, `tempo` o segundo marcado (ou `null`). */
export type PalavraMarcada = { texto: string; verso: number; tempo: number | null }
/** `proxima` é o índice da palavra que a próxima marca preenche; `palavras.length` quando não resta nenhuma. */
export type Marcacao = { palavras: PalavraMarcada[]; proxima: number }

function primeiraSemTempo(palavras: PalavraMarcada[]): number {
  const i = palavras.findIndex((p) => p.tempo === null)
  return i < 0 ? palavras.length : i
}

/**
 * Palavras da letra, sem tempo. Com `tempos` de antes (modelo ou marcação anterior), a letra é realinhada a eles
 * por `alinharLetra` e só as palavras que casaram guardam o tempo; as outras ficam sem. A próxima é a primeira sem tempo.
 */
export function iniciarMarcacao(letra: string, tempos: PalavraOuvida[] = []): Marcacao {
  const linhas = letra
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/).filter(Boolean))
    .filter((l) => l.length > 0)
  const casadas: Array<number | null> =
    tempos.length > 0
      ? alinharLetra(letra, tempos).versos.flat().map((p) => (p.casou ? p.inicio : null))
      : []
  let k = 0
  const palavras = linhas.flatMap((linha, verso) =>
    linha.map((texto) => ({ texto, verso, tempo: casadas[k++] ?? null })),
  )
  return { palavras, proxima: primeiraSemTempo(palavras) }
}

/** Dá o tempo à próxima palavra e avança. Sem próxima, devolve a mesma marcação. */
export function marcar(m: Marcacao, tempo: number): Marcacao {
  if (m.proxima >= m.palavras.length) return m
  const palavras = m.palavras.slice()
  palavras[m.proxima] = { ...palavras[m.proxima], tempo }
  return { palavras, proxima: m.proxima + 1 }
}

/** Tira o tempo da palavra anterior à próxima e volta a ela. */
export function desfazer(m: Marcacao): Marcacao {
  if (m.proxima <= 0) return m
  const palavras = m.palavras.slice()
  const i = m.proxima - 1
  palavras[i] = { ...palavras[i], tempo: null }
  return { palavras, proxima: i }
}

/** Torna `indice` a próxima palavra (sem apagar nenhum tempo). */
export function irPara(m: Marcacao, indice: number): Marcacao {
  const proxima = Math.min(Math.max(0, Math.trunc(indice)), m.palavras.length)
  return proxima === m.proxima ? m : { ...m, proxima }
}

/** "12.4", "12,4", "0:12.4" ou "1:05" em segundos; qualquer outra coisa é `null`. */
function lerSegundos(texto: string): number | null {
  const achou = /^(?:(\d+):)?(\d+(?:[.,]\d+)?)$/.exec(texto.trim())
  if (!achou) return null
  const segundos = Number(achou[2].replace(',', '.'))
  const total = Number(achou[1] ?? 0) * 60 + segundos
  return Number.isFinite(total) ? total : null
}

/**
 * Troca o tempo de uma palavra pelo que foi digitado; texto inválido, vazio ou acima da duração do player (quando
 * conhecida) apaga o tempo.
 */
export function editarTempo(m: Marcacao, indice: number, texto: string, duracao: number | null = null): Marcacao {
  if (indice < 0 || indice >= m.palavras.length) return m
  const palavras = m.palavras.slice()
  const lido = lerSegundos(texto)
  palavras[indice] = { ...palavras[indice], tempo: lido !== null && duracao !== null && lido > duracao ? null : lido }
  return { ...m, palavras }
}

/** Folga, em segundos, que o servidor dá além da duração da música. */
export const FOLGA_DURACAO_S = 1

/** Uma marca que o servidor recusaria: `antes` vem antes da anterior; `alem` passa do fim da música. */
export type ProblemaDeTempo = { indice: number; tipo: 'antes' | 'alem' }

/** As marcas fora de ordem ou além do fim (duração + 1 s); palavras sem tempo são puladas. */
export function problemasDeTempo(tempos: Array<number | null>, duracao: number | null): ProblemaDeTempo[] {
  const problemas: ProblemaDeTempo[] = []
  let anterior = 0
  tempos.forEach((t, indice) => {
    if (t === null) return
    if (t < anterior) problemas.push({ indice, tipo: 'antes' })
    else if (duracao !== null && t > duracao + FOLGA_DURACAO_S) problemas.push({ indice, tipo: 'alem' })
    anterior = Math.max(anterior, t)
  })
  return problemas
}

/** Quantas palavras ainda não têm tempo. */
export function faltando(m: Marcacao): number {
  return m.palavras.reduce((n, p) => (p.tempo === null ? n + 1 : n), 0)
}

/** Os versos com o tempo marcado de cada palavra; `null` se faltar alguma (ou se não houver palavras). */
export function versosMarcados(m: Marcacao): VersoAlinhado[] | null {
  if (m.palavras.length === 0) return null
  const versos: VersoAlinhado[] = []
  for (const p of m.palavras) {
    if (p.tempo === null) return null
    ;(versos[p.verso] ??= []).push({ texto: p.texto, inicio: p.tempo, casou: true })
  }
  return versos
}
