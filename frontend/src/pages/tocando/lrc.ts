/** Uma palavra com o segundo em que começa e o segundo em que termina de ser cantada. */
export type Palavra = { tempo: number; fim: number; texto: string }

/**
 * Um verso com o segundo em que começa a ser cantado. Texto vazio é uma pausa (trecho instrumental, sem palavras).
 * `refrao` é verdadeiro quando o mesmo texto aparece em 2 ou mais versos.
 */
export type Verso = { tempo: number; texto: string; palavras: Palavra[]; refrao: boolean }

const MARCA_TEMPO = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g
const SO_MARCAS = /^(\s*\[[^\]]*\])+/
const MARCA_PALAVRA = /<(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)>/g
const QUALQUER_MARCA = /<[^>]*>/g

/** Parte do intervalo até o próximo verso que a estimativa considera cantada (o resto é respiro). */
const FRACAO_CANTADA = 0.9
/** Tempo máximo, em segundos, que a estimativa e a última palavra com marca dão a cada palavra. */
const MAX_POR_PALAVRA_S = 0.6

type Bruto = { tempo: number; texto: string; marcas: Marcada[] | null; fimMarcado: number | null }
type Marcada = { tempo: number; texto: string }

function paraSegundos(minutos: string, segundos: string): number {
  return Number(minutos) * 60 + Number(segundos.replace(':', '.'))
}

/** Lê as marcas de palavra de um trecho de letra; sem marcas (ou com marca malformada) devolve só o texto limpo. */
function lerMarcasDePalavra(resto: string): { texto: string; marcas: Marcada[] | null; fimMarcado: number | null } {
  const juntaEspacos = (s: string) => s.trim().replace(/\s+/g, ' ')
  const limpo = juntaEspacos(resto.replace(QUALQUER_MARCA, ' '))
  const achadas = [...resto.matchAll(MARCA_PALAVRA)]
  const malformada = resto.replace(MARCA_PALAVRA, '').search(QUALQUER_MARCA) !== -1
  if (achadas.length === 0 || malformada || resto.slice(0, achadas[0].index).trim() !== '') {
    return { texto: limpo, marcas: null, fimMarcado: null }
  }

  const marcas: Marcada[] = []
  let fimMarcado: number | null = null
  achadas.forEach((marca, i) => {
    const tempo = paraSegundos(marca[1], marca[2])
    const inicioTexto = marca.index + marca[0].length
    const fimTexto = i + 1 < achadas.length ? achadas[i + 1].index : resto.length
    const texto = juntaEspacos(resto.slice(inicioTexto, fimTexto))
    if (texto !== '') marcas.push({ tempo, texto })
    else if (i === achadas.length - 1) fimMarcado = tempo
  })
  if (marcas.length === 0) return { texto: limpo, marcas: null, fimMarcado: null }
  return { texto: marcas.map((m) => m.texto).join(' '), marcas, fimMarcado }
}

/** Duração, em segundos, que o verso leva sendo cantado, estimada pelo intervalo até o próximo e pelo nº de palavras. */
function duracaoCantada(nPalavras: number, tempo: number, proximo: number | undefined): number {
  const teto = nPalavras * MAX_POR_PALAVRA_S
  return proximo === undefined ? teto : Math.min(FRACAO_CANTADA * (proximo - tempo), teto)
}

/** Palavras sem marca: a duração cantada é dividida na proporção de (letras + 1) de cada uma. */
function estimarPalavras(texto: string, tempo: number, duracao: number): Palavra[] {
  const textos = texto.split(/\s+/)
  const pesos = textos.map((t) => t.length + 1)
  const total = pesos.reduce((a, b) => a + b, 0)
  let inicio = tempo
  return textos.map((t, i) => {
    const fim = inicio + (duracao * pesos[i]) / total
    const palavra = { tempo: inicio, fim, texto: t }
    inicio = fim
    return palavra
  })
}

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
}

/**
 * Lê uma letra no formato LRC ("[01:23.45] verso"). Uma linha pode ter vários tempos ("[00:12.00][00:45.00] refrão");
 * marcas de metadados ("[ar:Artista]") e linhas sem tempo são ignoradas. Devolve os versos em ordem de tempo.
 * Marcas de palavra ("<00:12.40>até <00:12.95>a") dão o tempo de cada palavra, mas só no primeiro tempo da linha;
 * sem elas (ou nas cópias seguintes) o tempo das palavras é estimado.
 */
export function lerLrc(lrc: string): Verso[] {
  const brutos: Bruto[] = []
  for (const linha of lrc.split(/\r?\n/)) {
    const prefixo = linha.match(SO_MARCAS)?.[0]
    if (!prefixo) continue
    const resto = linha.slice(prefixo.length)
    const lido = lerMarcasDePalavra(resto)
    let primeiro = true
    for (const marca of prefixo.matchAll(MARCA_TEMPO)) {
      const tempo = paraSegundos(marca[1], marca[2])
      if (!Number.isFinite(tempo)) continue
      if (primeiro) brutos.push({ tempo, ...lido })
      else brutos.push({ tempo, texto: lido.texto, marcas: null, fimMarcado: null })
      primeiro = false
    }
  }
  brutos.sort((a, b) => a.tempo - b.tempo)

  const versos = brutos.map<Verso>((bruto, i) => {
    const { tempo, texto, marcas, fimMarcado } = bruto
    if (texto === '') return { tempo, texto, palavras: [], refrao: false }
    const nPalavras = texto.split(/\s+/).length
    const duracao = duracaoCantada(nPalavras, tempo, brutos[i + 1]?.tempo)
    if (!marcas) return { tempo, texto, palavras: estimarPalavras(texto, tempo, duracao), refrao: false }

    const palavras = marcas.map<Palavra>((m, j) => {
      const ultima = j === marcas.length - 1
      const fim = ultima
        ? (fimMarcado ?? Math.min(m.tempo + MAX_POR_PALAVRA_S, brutos[i + 1]?.tempo ?? Infinity))
        : marcas[j + 1].tempo
      return { tempo: m.tempo, fim, texto: m.texto }
    })
    return { tempo, texto, palavras, refrao: false }
  })

  const contagem = new Map<string, number>()
  for (const v of versos) {
    const chave = normalizar(v.texto)
    if (chave) contagem.set(chave, (contagem.get(chave) ?? 0) + 1)
  }
  for (const v of versos) v.refrao = (contagem.get(normalizar(v.texto)) ?? 0) >= 2 && v.texto !== ''
  return versos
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

/**
 * Palavra do verso sendo cantada na posição (s): `indice` é a última que já começou (-1 antes da primeira) e
 * `progresso` (0 a 1) quanto dela já foi cantado. As palavras antes de `indice` já foram cantadas.
 */
export function palavraNaPosicao(verso: Verso, posicao: number): { indice: number; progresso: number } {
  let indice = -1
  for (let i = 0; i < verso.palavras.length && verso.palavras[i].tempo <= posicao; i++) indice = i
  if (indice < 0) return { indice, progresso: 0 }
  const { tempo, fim } = verso.palavras[indice]
  const progresso = fim > tempo ? (posicao - tempo) / (fim - tempo) : 1
  return { indice, progresso: Math.min(1, Math.max(0, progresso)) }
}
