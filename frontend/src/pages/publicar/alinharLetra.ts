import { lerLrc } from '../tocando/lrc'

/** Uma palavra que o modelo ouviu, com o segundo em que começa e o segundo em que termina. */
export type PalavraOuvida = { texto: string; inicio: number; fim: number }
/** Uma palavra da letra com o tempo de início; `casou` é falso quando o tempo é só uma estimativa. */
export type PalavraAlinhada = { texto: string; inicio: number; casou: boolean }
export type VersoAlinhado = PalavraAlinhada[]

/** Segundos que cada palavra sem vizinha casada ganha a partir da palavra casada mais próxima. */
const PASSO_NAS_PONTAS_S = 0.3
/** Pausa, em segundos, entre duas palavras ouvidas que vira quebra de verso. */
const PAUSA_DE_VERSO_S = 1

/** Minúsculas, sem acento, só letras e números. */
function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * Pares [índice na letra, índice nas ouvidas] da maior subsequência comum das duas listas de palavras normalizadas.
 * Programação dinâmica em O(n·m) com uma tabela de Uint16 (letras de ~600 palavras cabem folgadas).
 */
function casar(letra: string[], ouvidas: string[]): Array<[number, number]> {
  const n = letra.length
  const m = ouvidas.length
  const largura = m + 1
  const tabela = new Uint16Array((n + 1) * largura)
  for (let i = 1; i <= n; i++) {
    const a = letra[i - 1]
    for (let j = 1; j <= m; j++) {
      tabela[i * largura + j] =
        a !== '' && a === ouvidas[j - 1]
          ? tabela[(i - 1) * largura + j - 1] + 1
          : Math.max(tabela[(i - 1) * largura + j], tabela[i * largura + j - 1])
    }
  }
  const pares: Array<[number, number]> = []
  let i = n
  let j = m
  while (i > 0 && j > 0) {
    if (letra[i - 1] !== '' && letra[i - 1] === ouvidas[j - 1]) {
      pares.push([i - 1, j - 1])
      i--
      j--
    } else if (tabela[(i - 1) * largura + j] >= tabela[i * largura + j - 1]) i--
    else j--
  }
  return pares.reverse()
}

/**
 * Dá a cada palavra da letra o tempo em que o modelo a ouviu. Palavras sem par recebem tempo estimado:
 * entre duas casadas, repartido na proporção de (letras + 1); nas pontas, 0,3 s por palavra a partir da vizinha.
 * Linhas vazias não viram verso.
 */
export function alinharLetra(
  letra: string,
  ouvidas: PalavraOuvida[],
): { versos: VersoAlinhado[]; casadas: number; total: number } {
  const linhas = letra
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/).filter(Boolean))
    .filter((l) => l.length > 0)
  const textos = linhas.flat()
  const chaves = textos.map(normalizar)
  const pares = casar(
    chaves,
    ouvidas.map((p) => normalizar(p.texto)),
  )

  const inicios = new Array<number>(textos.length).fill(0)
  const casou = new Array<boolean>(textos.length).fill(false)
  for (const [i, j] of pares) {
    inicios[i] = ouvidas[j].inicio
    casou[i] = true
  }

  if (pares.length === 0) {
    for (let i = 0; i < textos.length; i++) inicios[i] = i * PASSO_NAS_PONTAS_S
  } else {
    const primeira = pares[0][0]
    for (let i = 0; i < primeira; i++) inicios[i] = Math.max(0, inicios[primeira] - (primeira - i) * PASSO_NAS_PONTAS_S)
    const ultima = pares[pares.length - 1][0]
    for (let i = ultima + 1; i < textos.length; i++) inicios[i] = inicios[ultima] + (i - ultima) * PASSO_NAS_PONTAS_S

    for (let k = 0; k + 1 < pares.length; k++) {
      const de = pares[k][0]
      const ate = pares[k + 1][0]
      if (ate - de < 2) continue
      // A casada `de` e as sem par que vêm depois dividem o intervalo até a próxima casada.
      const pesos: number[] = []
      for (let i = de; i < ate; i++) pesos.push(chaves[i].length + 1)
      const soma = pesos.reduce((a, b) => a + b, 0)
      const duracao = inicios[ate] - inicios[de]
      let acumulado = pesos[0]
      for (let i = de + 1; i < ate; i++) {
        inicios[i] = inicios[de] + (duracao * acumulado) / soma
        acumulado += pesos[i - de]
      }
    }
  }

  let indice = 0
  const versos = linhas.map((linha) =>
    linha.map<PalavraAlinhada>((texto) => {
      const i = indice++
      return { texto, inicio: inicios[i], casou: casou[i] }
    }),
  )
  return { versos, casadas: pares.length, total: textos.length }
}

function marca(segundos: number): string {
  const centesimos = Math.round(Math.max(0, segundos) * 100)
  const min = Math.floor(centesimos / 6000)
  const resto = centesimos - min * 6000
  const s = Math.floor(resto / 100)
  const cs = resto % 100
  const doisDigitos = (n: number) => String(n).padStart(2, '0')
  return `${doisDigitos(min)}:${doisDigitos(s)}.${doisDigitos(cs)}`
}

/** LRC estendido: uma linha por verso, "[mm:ss.xx] <mm:ss.xx>palavra <mm:ss.xx>palavra". */
export function montarLrc(versos: VersoAlinhado[]): string {
  return versos
    .filter((v) => v.length > 0)
    .map((v) => `[${marca(v[0].inicio)}] ${v.map((p) => `<${marca(p.inicio)}>${p.texto}`).join(' ')}`)
    .join('\n')
}

/** Lê os tempos de uma letra guardada como se fossem palavras que o modelo ouviu (para realinhar o texto editado). */
export function palavrasDoLrc(lrc: string): PalavraOuvida[] {
  return lerLrc(lrc).flatMap((verso) => verso.palavras.map((p) => ({ texto: p.texto, inicio: p.tempo, fim: p.fim })))
}

/** O texto das palavras ouvidas, com um verso novo a cada pausa de mais de 1 s. */
export function letraDasOuvidas(ouvidas: PalavraOuvida[]): string {
  let texto = ''
  ouvidas.forEach((p, i) => {
    if (i > 0) texto += p.inicio - ouvidas[i - 1].fim > PAUSA_DE_VERSO_S ? '\n' : ' '
    texto += p.texto
  })
  return texto
}
