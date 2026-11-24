import { useEffect, type RefObject } from 'react'

/**
 * Ritmo da música tocando, lido do AnalyserNode a cada quadro.
 * - grave / medio: energia média das faixas (0 a 1).
 * - media: média lenta do grave, a referência para achar a batida.
 * - pulso: 1 na batida, decaindo até 0. É o que faz as luzes piscarem.
 */
export type Ritmo = { grave: number; medio: number; media: number; pulso: number }

export const RITMO_ZERO: Ritmo = { grave: 0, medio: 0, media: 0, pulso: 0 }

/** fftSize 1024 a 44,1 kHz: cada faixa tem ~43 Hz. Grave = 43 a 215 Hz (bumbo, baixo); médio = 215 Hz a 2,7 kHz. */
export const TAMANHO_FFT = 1024
const GRAVE: [number, number] = [1, 5]
const MEDIO: [number, number] = [5, 64]

const CONSTANTE_MEDIA_S = 1.2
const CONSTANTE_PULSO_S = 0.16
/** A batida precisa passar a média em 18% (mais uma folga) e ter corpo; logo depois de uma batida, não conta outra. */
const LIMIAR_RELATIVO = 1.18
const FOLGA = 0.03
const GRAVE_MINIMO = 0.2
const PULSO_REFRATARIO = 0.6

function energia(freq: ArrayLike<number>, [de, ate]: [number, number]): number {
  const fim = Math.min(ate, freq.length)
  if (fim <= de) return 0
  let soma = 0
  for (let i = de; i < fim; i++) soma += freq[i]
  return soma / (fim - de) / 255
}

/** Função pura: espectro do quadro + ritmo anterior + tempo passado (s) → ritmo novo. */
export function medirRitmo(freq: ArrayLike<number>, anterior: Ritmo, dt: number): Ritmo {
  const passo = Math.max(0, dt)
  const grave = energia(freq, GRAVE)
  const medio = energia(freq, MEDIO)
  const media = anterior.media + (grave - anterior.media) * (1 - Math.exp(-passo / CONSTANTE_MEDIA_S))
  const batida =
    grave > GRAVE_MINIMO && grave > anterior.media * LIMIAR_RELATIVO + FOLGA && anterior.pulso < PULSO_REFRATARIO
  const pulso = batida ? 1 : anterior.pulso * Math.exp(-passo / CONSTANTE_PULSO_S)
  return { grave, medio, media, pulso: pulso < 0.001 ? 0 : pulso }
}

export function movimentoReduzido(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
}

/* Laço único de animação: lê o analisador uma vez por quadro e entrega o ritmo a quem assinou
   (a paisagem e os elementos que pulsam). Só roda enquanto há música ou algo ainda se movendo. */

/** Devolve true enquanto ainda precisa de quadros (ex.: a paisagem desacelerando depois da pausa). */
type Ouvinte = (ritmo: Ritmo, dt: number) => boolean | void

let analisador: AnalyserNode | null = null
let espectro: Uint8Array<ArrayBuffer> | null = null
let tocando = false
let atual: Ritmo = RITMO_ZERO
let quadro: number | null = null
let ultimoInstante = 0
const ouvintes = new Set<Ouvinte>()
const SILENCIO = new Uint8Array(0)

export function ritmoAtual(): Ritmo {
  return atual
}

export function estaTocando(): boolean {
  return tocando
}

export function definirAnalisador(novo: AnalyserNode): void {
  analisador = novo
  espectro = new Uint8Array(novo.frequencyBinCount)
}

export function definirTocando(valor: boolean): void {
  tocando = valor
  acordar()
}

function passo(instante: number): void {
  quadro = null
  const dt = ultimoInstante ? Math.min(0.1, (instante - ultimoInstante) / 1000) : 1 / 60
  ultimoInstante = instante
  if (tocando && analisador && espectro) {
    analisador.getByteFrequencyData(espectro)
    atual = medirRitmo(espectro, atual, dt)
  } else {
    // Pausado: o pulso apaga aos poucos em vez de cortar.
    atual = medirRitmo(SILENCIO, atual, dt)
  }
  let continuar = tocando || atual.pulso > 0
  for (const ouvinte of ouvintes) {
    if (ouvinte(atual, dt) === true) continuar = true
  }
  if (continuar && ouvintes.size > 0) quadro = requestAnimationFrame(passo)
  else ultimoInstante = 0
}

/** Recomeça o laço se ele estava parado. */
export function acordar(): void {
  if (quadro !== null || ouvintes.size === 0 || typeof requestAnimationFrame !== 'function') return
  quadro = requestAnimationFrame(passo)
}

export function assinarQuadro(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte)
  acordar()
  return () => {
    ouvintes.delete(ouvinte)
    if (ouvintes.size === 0 && quadro !== null) {
      cancelAnimationFrame(quadro)
      quadro = null
      ultimoInstante = 0
    }
  }
}

/**
 * Escreve --pulso (0 a 1) no elemento a cada quadro. Com movimento reduzido, nada pulsa.
 * `montado` avisa quando o elemento passa a existir (ex.: a barra do player só aparece com música).
 */
export function usePulso(ref: RefObject<HTMLElement | null>, montado = true): void {
  useEffect(() => {
    const el = ref.current
    if (!montado || !el || movimentoReduzido()) return
    let anterior = -1
    const sair = assinarQuadro((r) => {
      const valor = Math.round(r.pulso * 100) / 100
      if (valor !== anterior) {
        el.style.setProperty('--pulso', String(valor))
        anterior = valor
      }
    })
    return () => {
      sair()
      el.style.removeProperty('--pulso')
    }
  }, [ref, montado])
}
