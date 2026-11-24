/*
 * Letreiro de LED de verdade: uma matriz de pontos onde se veem também os LEDs apagados.
 * Fonte 5×7 (a dos letreiros de ônibus e painéis antigos); '#' aceso, '.' apagado, linhas separadas por espaço.
 */
const FONTE: Record<string, string> = {
  A: '.###. #...# #...# ##### #...# #...# #...#',
  B: '####. #...# #...# ####. #...# #...# ####.',
  C: '.###. #...# #.... #.... #.... #...# .###.',
  D: '####. #...# #...# #...# #...# #...# ####.',
  E: '##### #.... #.... ####. #.... #.... #####',
  F: '##### #.... #.... ####. #.... #.... #....',
  G: '.###. #...# #.... #.### #...# #...# .####',
  H: '#...# #...# #...# ##### #...# #...# #...#',
  I: '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
  J: '..### ...#. ...#. ...#. ...#. #..#. .##..',
  K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
  L: '#.... #.... #.... #.... #.... #.... #####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
  N: '#...# #...# ##..# #.#.# #..## #...# #...#',
  O: '.###. #...# #...# #...# #...# #...# .###.',
  P: '####. #...# #...# ####. #.... #.... #....',
  Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
  R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.#### #.... #.... .###. ....# ....# ####.',
  T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  U: '#...# #...# #...# #...# #...# #...# .###.',
  V: '#...# #...# #...# #...# #...# .#.#. ..#..',
  W: '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
  X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
  Z: '##### ....# ...#. ..#.. .#... #.... #####',
  '0': '.###. #...# #..## #.#.# ##..# #...# .###.',
  '1': '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
  '2': '.###. #...# ....# ...#. ..#.. .#... #####',
  '3': '##### ...#. ..#.. ...#. ....# #...# .###.',
  '4': '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
  '5': '##### #.... ####. ....# ....# #...# .###.',
  '6': '..##. .#... #.... ####. #...# #...# .###.',
  '7': '##### ....# ...#. ..#.. .#... .#... .#...',
  '8': '.###. #...# #...# .###. #...# #...# .###.',
  '9': '.###. #...# #...# .#### ....# ...#. .##..',
  '-': '..... ..... ..... ##### ..... ..... .....',
  '.': '..... ..... ..... ..... ..... .##.. .##..',
  ' ': '..... ..... ..... ..... ..... ..... .....',
}

const LARGURA_GLIFO = 5
const ALTURA_GLIFO = 7
const ESPACO = 1
const MARGEM_X = 2
const MARGEM_Y = 1

const GLIFOS: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries(FONTE).map(([letra, desenho]) => [
    letra,
    Uint8Array.from(desenho.replace(/ /g, ''), (c) => (c === '#' ? 1 : 0)),
  ]),
)

export type Matriz = { colunas: number; linhas: number; acesos: Uint8Array }

/**
 * Texto → matriz de pontos (linha a linha, 1 = aceso). Como num letreiro de ônibus: tudo em maiúsculas, sem acento
 * (Á vira A); caractere sem desenho vira espaço.
 */
export function rasterizar(texto: string): Matriz {
  const letras = Array.from(texto.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase())
  const larguraTexto = letras.length > 0 ? letras.length * (LARGURA_GLIFO + ESPACO) - ESPACO : 0
  const colunas = larguraTexto + 2 * MARGEM_X
  const linhas = ALTURA_GLIFO + 2 * MARGEM_Y
  const acesos = new Uint8Array(colunas * linhas)
  letras.forEach((letra, i) => {
    const glifo = GLIFOS[letra] ?? GLIFOS[' ']
    const x0 = MARGEM_X + i * (LARGURA_GLIFO + ESPACO)
    for (let y = 0; y < ALTURA_GLIFO; y++) {
      for (let x = 0; x < LARGURA_GLIFO; x++) {
        if (glifo[y * LARGURA_GLIFO + x]) acesos[(MARGEM_Y + y) * colunas + x0 + x] = 1
      }
    }
  })
  return { colunas, linhas, acesos }
}

const COR_LED = '#ffb000'
/** Centro mais quente do LED aceso. */
const COR_NUCLEO = '#ffe2a3'
/** LED apagado: âmbar escuro, visível só de perto, como num letreiro de verdade. */
const COR_APAGADO = '#21180a'

/** Camadas desenhadas uma vez por tamanho; cada quadro só as recompõe (barato o bastante para 60 Hz). */
export type Camadas = {
  matriz: Matriz
  largura: number
  altura: number
  passoX: number
  passoY: number
  raio: number
  apagados: HTMLCanvasElement
  acesos: HTMLCanvasElement
  brilho: HTMLCanvasElement
}

function criarCanvas(largura: number, altura: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = largura
  c.height = altura
  return c
}

/** `largura`/`altura` em pixels do canvas (já multiplicados pelo devicePixelRatio). */
export function prepararCamadas(matriz: Matriz, largura: number, altura: number): Camadas | null {
  if (largura < matriz.colunas || altura < matriz.linhas) return null
  const passoX = largura / matriz.colunas
  const passoY = altura / matriz.linhas
  const raio = Math.min(passoX, passoY) * 0.38
  const apagados = criarCanvas(largura, altura)
  const acesos = criarCanvas(largura, altura)
  const brilho = criarCanvas(largura, altura)
  const a = apagados.getContext('2d')
  const b = acesos.getContext('2d')
  const g = brilho.getContext('2d')
  if (!a || !b || !g) return null

  a.fillStyle = COR_APAGADO
  g.fillStyle = COR_LED
  g.shadowColor = COR_LED
  g.shadowBlur = Math.min(passoX, passoY) * 1.6
  for (let y = 0; y < matriz.linhas; y++) {
    for (let x = 0; x < matriz.colunas; x++) {
      const cx = (x + 0.5) * passoX
      const cy = (y + 0.5) * passoY
      a.beginPath()
      a.arc(cx, cy, raio, 0, Math.PI * 2)
      a.fill()
      if (!matriz.acesos[y * matriz.colunas + x]) continue
      // LED aceso: corpo âmbar com o centro mais claro.
      const ponto = b.createRadialGradient(cx - raio * 0.2, cy - raio * 0.2, 0, cx, cy, raio)
      ponto.addColorStop(0, COR_NUCLEO)
      ponto.addColorStop(0.55, COR_LED)
      ponto.addColorStop(1, COR_LED)
      b.fillStyle = ponto
      b.beginPath()
      b.arc(cx, cy, raio, 0, Math.PI * 2)
      b.fill()
      g.beginPath()
      g.arc(cx, cy, raio, 0, Math.PI * 2)
      g.fill()
    }
  }
  return { matriz, largura, altura, passoX, passoY, raio, apagados, acesos, brilho }
}

/**
 * Compõe um quadro. `progresso` (0 a 1): quantas colunas já foram escritas (o letreiro se reescreve da esquerda
 * para a direita, coluna a coluna). `pulso` (0 a 1): o brilho extra da batida.
 */
export function comporQuadro(ctx: CanvasRenderingContext2D, c: Camadas, progresso: number, pulso: number): void {
  ctx.clearRect(0, 0, c.largura, c.altura)
  ctx.drawImage(c.apagados, 0, 0)
  const colunasEscritas = Math.round(Math.min(1, Math.max(0, progresso)) * c.matriz.colunas)
  if (colunasEscritas > 0) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, colunasEscritas * c.passoX, c.altura)
    ctx.clip()
    ctx.globalAlpha = 0.5 + 0.35 * pulso
    ctx.drawImage(c.brilho, 0, 0)
    if (pulso > 0.01) {
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = 0.55 * pulso
      ctx.drawImage(c.brilho, 0, 0)
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.globalAlpha = 1
    ctx.drawImage(c.acesos, 0, 0)
    ctx.restore()
  }
  // A coluna sendo escrita acende fraca inteira, como a cabeça de varredura de um painel.
  if (progresso < 1 && colunasEscritas < c.matriz.colunas) {
    ctx.fillStyle = 'rgba(255, 176, 0, 0.35)'
    const cx = (colunasEscritas + 0.5) * c.passoX
    for (let y = 0; y < c.matriz.linhas; y++) {
      ctx.beginPath()
      ctx.arc(cx, (y + 0.5) * c.passoY, c.raio, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
