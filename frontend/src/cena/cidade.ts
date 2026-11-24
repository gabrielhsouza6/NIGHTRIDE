import type { Ritmo } from '../player/ritmo'

/*
 * A cidade vista do ônibus à noite, desenhada num <canvas>. Tudo é relativo à altura da janela,
 * então a mesma cena serve para a janela grande do banco e para a faixa estreita do bagageiro.
 *
 * Camadas (de trás para frente), cada uma andando numa velocidade (paralaxe):
 *   céu → brilho de sódio no horizonte → prédios distantes → prédios próximos → rua → postes → faróis → gotas no vidro.
 * O ritmo entra assim: o grave acelera o ônibus; a batida acende janelas, aumenta o halo dos postes e solta faróis.
 */

const SODIO = '255, 154, 46'
const CHUVA = '223, 230, 242'
const LARGURA_MUNDO = 2600
const DISTANCIA_POSTES = 340

type Predio = { x: number; largura: number; altura: number; semente: number }
type Farol = { x: number; y: number; comprimento: number; velocidade: number; quente: boolean; vida: number }
type Gota = { x: number; y: number; raio: number }

/** Número pseudoaleatório estável (0 a 1) para a mesma entrada: a cidade é sempre a mesma. */
function ruido(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

function gerarPredios(semente: number, larguraMin: number, larguraMax: number, alturaMin: number, alturaMax: number): Predio[] {
  const predios: Predio[] = []
  let x = 0
  let i = 0
  while (x < LARGURA_MUNDO) {
    const largura = larguraMin + ruido(semente, i, 1) * (larguraMax - larguraMin)
    const altura = alturaMin + ruido(semente, i, 2) * (alturaMax - alturaMin)
    predios.push({ x, largura, altura, semente: semente * 1000 + i })
    x += largura + ruido(semente, i, 3) * 10
    i++
  }
  return predios
}

const LONGE = gerarPredios(7, 50, 130, 0.25, 0.6)
const PERTO = gerarPredios(19, 70, 170, 0.35, 0.95)

const GOTAS: Gota[] = Array.from({ length: 70 }, (_, i) => ({
  x: ruido(i, 41),
  y: ruido(i, 43),
  raio: 0.8 + ruido(i, 47) * 1.9,
}))

/**
 * Estado do mundo, guardado fora dos componentes: trocar de lugar no ônibus não reinicia a viagem.
 * Só uma Paisagem por vez chama avancar (a da Janela).
 */
const mundo = {
  deslocamento: 0,
  velocidade: 0,
  farois: [] as Farol[],
}

/** Avança a viagem. Devolve true enquanto o ônibus ainda se move (precisa de mais quadros). */
export function avancar(ritmo: Ritmo, dt: number, tocando: boolean): boolean {
  const alvo = tocando ? 70 + ritmo.grave * 320 : 0
  mundo.velocidade += (alvo - mundo.velocidade) * Math.min(1, dt * 1.6)
  if (!tocando && mundo.velocidade < 0.5) mundo.velocidade = 0
  mundo.deslocamento += mundo.velocidade * dt

  // Faróis na contramão: alguns aleatórios (mais com o médio alto) e um a cada batida.
  const chance = tocando ? (0.5 + ritmo.medio * 3) * dt : 0
  if (ritmo.batida || Math.random() < chance) {
    mundo.farois.push({
      x: 1.08,
      y: Math.random(),
      comprimento: 30 + Math.random() * 130,
      velocidade: 0.5 + Math.random() * 0.5,
      quente: Math.random() < 0.55,
      vida: 1,
    })
  }
  for (const f of mundo.farois) {
    f.x -= f.velocidade * dt * (0.4 + mundo.velocidade / 260)
    if (!tocando) f.vida -= dt * 1.5
  }
  mundo.farois = mundo.farois.filter((f) => f.x > -0.3 && f.vida > 0)
  return mundo.velocidade > 0 || mundo.farois.length > 0
}

function desenharPredios(
  ctx: CanvasRenderingContext2D,
  predios: Predio[],
  deslocamento: number,
  base: number,
  escala: number,
  largura: number,
  cor: string,
  brilhoJanelas: number,
  pulso: number,
) {
  const inicio = ((deslocamento % LARGURA_MUNDO) + LARGURA_MUNDO) % LARGURA_MUNDO
  const andar = Math.max(7, escala * 0.03)
  const coluna = Math.max(6, escala * 0.024)
  for (const volta of [0, LARGURA_MUNDO]) {
    for (const p of predios) {
      const x = p.x - inicio + volta
      if (x > largura || x + p.largura < 0) continue
      const altura = p.altura * escala
      const topo = base - altura
      ctx.fillStyle = cor
      ctx.fillRect(x, topo, p.largura, altura + 1)

      // Janelas: algumas acesas (quentes ou frias); umas poucas são "do ritmo" e acendem na batida.
      const linhas = Math.min(28, Math.floor((altura - andar) / andar))
      const colunas = Math.floor((p.largura - coluna) / coluna)
      const tamanho = Math.max(2, coluna * 0.45)
      for (let l = 0; l < linhas; l++) {
        for (let c = 0; c < colunas; c++) {
          const sorteio = ruido(p.semente, l, c)
          const doRitmo = sorteio > 0.955
          if (sorteio > 0.3 && !doRitmo) continue
          let alfa = doRitmo ? pulso * 0.95 : brilhoJanelas * (0.35 + sorteio)
          if (alfa < 0.04) continue
          alfa = Math.min(1, alfa)
          const quente = ruido(p.semente, l, c + 99) > 0.35
          ctx.fillStyle = quente ? `rgba(${SODIO}, ${alfa})` : `rgba(${CHUVA}, ${alfa * 0.8})`
          ctx.fillRect(x + coluna * 0.6 + c * coluna, topo + andar * 0.8 + l * andar, tamanho, tamanho * 1.3)
        }
      }
    }
  }
}

/** Desenha um quadro. `largura`/`altura` em pixels CSS (o contexto já está escalado pelo devicePixelRatio). */
export function desenhar(ctx: CanvasRenderingContext2D, largura: number, altura: number, ritmo: Ritmo): void {
  const pulso = ritmo.pulso
  const horizonte = altura * 0.66
  const chao = horizonte + altura * 0.05

  const ceu = ctx.createLinearGradient(0, 0, 0, horizonte)
  ceu.addColorStop(0, '#070b17')
  ceu.addColorStop(0.7, '#152038')
  ceu.addColorStop(1, '#1f2440')
  ctx.fillStyle = ceu
  ctx.fillRect(0, 0, largura, horizonte + 2)

  // A cidade ilumina as nuvens baixas: brilho de sódio no horizonte, mais forte na batida.
  const brilho = ctx.createLinearGradient(0, horizonte - altura * 0.35, 0, horizonte)
  brilho.addColorStop(0, `rgba(${SODIO}, 0)`)
  // O horizonte respira com o grave (nivel) e acende mais na batida (pulso).
  brilho.addColorStop(1, `rgba(${SODIO}, ${0.1 + ritmo.nivel * 0.08 + pulso * 0.1})`)
  ctx.fillStyle = brilho
  ctx.fillRect(0, horizonte - altura * 0.35, largura, altura * 0.35)

  desenharPredios(ctx, LONGE, mundo.deslocamento * 0.12, horizonte, horizonte * 0.7, largura, '#111a31', 0.3, pulso * 0.6)
  desenharPredios(ctx, PERTO, mundo.deslocamento * 0.35, chao, horizonte * 0.85, largura, '#0a1021', 0.55, pulso)

  ctx.fillStyle = '#05080f'
  ctx.fillRect(0, chao, largura, altura - chao)

  // Postes: cabeça de sódio com halo; o halo cresce com a batida e a luz faz uma poça na rua.
  const desloc = mundo.deslocamento % DISTANCIA_POSTES
  const alturaPoste = altura * 0.62
  for (let x = -desloc; x < largura + DISTANCIA_POSTES; x += DISTANCIA_POSTES) {
    const topo = altura - alturaPoste
    ctx.fillStyle = '#03050b'
    ctx.fillRect(x - 1.5, topo, 3, alturaPoste)
    ctx.fillRect(x - 1.5, topo, altura * 0.05, 3)

    const cabecaX = x + altura * 0.05
    const raio = altura * 0.11 * (1 + ritmo.nivel * 0.15 + pulso * 0.45)
    const halo = ctx.createRadialGradient(cabecaX, topo + 4, 0, cabecaX, topo + 4, raio)
    halo.addColorStop(0, `rgba(${SODIO}, ${0.7 + pulso * 0.3})`)
    halo.addColorStop(0.25, `rgba(${SODIO}, ${0.22 + pulso * 0.2})`)
    halo.addColorStop(1, `rgba(${SODIO}, 0)`)
    ctx.fillStyle = halo
    ctx.fillRect(cabecaX - raio, topo + 4 - raio, raio * 2, raio * 2)

    const poca = ctx.createRadialGradient(cabecaX, altura * 0.97, 0, cabecaX, altura * 0.97, altura * 0.22)
    poca.addColorStop(0, `rgba(${SODIO}, ${0.16 + pulso * 0.12})`)
    poca.addColorStop(1, `rgba(${SODIO}, 0)`)
    ctx.fillStyle = poca
    ctx.fillRect(cabecaX - altura * 0.22, chao, altura * 0.44, altura - chao)
  }

  // Faróis na contramão: riscos borrados na faixa da rua.
  for (const f of mundo.farois) {
    const x = f.x * largura
    const y = chao + (altura - chao) * (0.2 + f.y * 0.35)
    const cor = f.quente ? SODIO : CHUVA
    const risco = ctx.createLinearGradient(x, 0, x + f.comprimento, 0)
    risco.addColorStop(0, `rgba(${cor}, ${0.85 * f.vida})`)
    risco.addColorStop(1, `rgba(${cor}, 0)`)
    ctx.fillStyle = risco
    ctx.fillRect(x, y - 1.5, f.comprimento, 3)
  }

  // Gotas paradas no vidro.
  for (const g of GOTAS) {
    const gx = g.x * largura
    const gy = g.y * altura
    ctx.fillStyle = `rgba(${CHUVA}, 0.14)`
    ctx.beginPath()
    ctx.arc(gx, gy, g.raio, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = `rgba(${CHUVA}, 0.35)`
    ctx.fillRect(gx - g.raio * 0.4, gy - g.raio * 0.5, 1, 1)
  }
}
