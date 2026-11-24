import { useEffect, type RefObject } from 'react'
import { Compasso, DetectorDeAtaques, Envelope, PICO_ENVELOPE_S, type Ataque } from './batida'

/**
 * Ritmo da música tocando, a cada quadro.
 * - grave / medio: energia das faixas (0 a 1), crua. O grave acelera o ônibus; o médio solta faróis.
 * - nivel: o grave suavizado (~0,12 s), a "respiração" da música entre as batidas.
 * - pulso: brilho da batida (0 a 1), com subida curta e queda de lâmpada. É o que pisca na interface.
 * - batida: true só no quadro em que uma batida acende.
 */
export type Ritmo = { grave: number; medio: number; nivel: number; pulso: number; batida: boolean }

export const RITMO_ZERO: Ritmo = { grave: 0, medio: 0, nivel: 0, pulso: 0, batida: false }

/** fftSize 1024 a 44,1 kHz: ~43 Hz por faixa e janela de 23 ms (boa para achar o começo do bumbo). */
export const TAMANHO_FFT = 1024
const GRAVE: [number, number] = [1, 5]
const MEDIO: [number, number] = [5, 64]
/** Escala de dB usada para levar a energia a 0..1 (a mesma do getByteFrequencyData padrão). */
const DB_MIN = -100
const DB_MAX = -30
const CONSTANTE_NIVEL_S = 0.12

/** O ataque é percebido ~15 ms depois de começar (metade da janela da FFT mais o quadro). */
const ATRASO_DETECCAO_S = 0.015
/** Da mudança de estilo até a luz aparecer na tela (composição + monitor). */
const LATENCIA_TELA_S = 0.02
/** Batida prevista cuja hora já passou há mais que isto não acende atrasada: espera a próxima. */
const TOLERANCIA_ATRASO_S = 0.05

/** Energia média das faixas [de, ate) de um espectro em dB, de 0 a 1. */
export function energiaDb(db: ArrayLike<number>, [de, ate]: [number, number]): number {
  const fim = Math.min(ate, db.length)
  if (fim <= de) return 0
  let soma = 0
  for (let i = de; i < fim; i++) {
    const v = db[i]
    soma += Number.isFinite(v) ? Math.min(1, Math.max(0, (v - DB_MIN) / (DB_MAX - DB_MIN))) : 0
  }
  return soma / (fim - de)
}

/**
 * Quanto depois da hora da batida no áudio a luz deve disparar para o pico coincidir com o som no ouvido.
 * O som demora `latenciaSaida` (placa de som, Bluetooth); a luz demora a tela e a subida do envelope.
 * Negativo quando dá para adiantar (só possível com a batida prevista pelo compasso).
 */
export function atrasoVisual(latenciaSaida: number): number {
  return latenciaSaida - LATENCIA_TELA_S - PICO_ENVELOPE_S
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
let espectro: Float32Array<ArrayBuffer> | null = null
let tocando = false
let atual: Ritmo = RITMO_ZERO
let quadro: number | null = null
let ultimoInstante = 0
const ouvintes = new Set<Ouvinte>()

const detector = new DetectorDeAtaques()
const compasso = new Compasso()
const envelope = new Envelope()
/** Batidas diretas (sem grade travada) esperando a hora de acender: `t` é a hora de acender. */
let pendentes: Ataque[] = []
/** Hora, no relógio do áudio, da última batida que acendeu. */
let ultimaBatida = -Infinity

export function ritmoAtual(): Ritmo {
  return atual
}

export function estaTocando(): boolean {
  return tocando
}

export function definirAnalisador(novo: AnalyserNode): void {
  analisador = novo
  espectro = new Float32Array(novo.frequencyBinCount)
}

/** Esquece ataques e grade: música nova, salto na posição ou pausa mudam a hora das batidas. */
export function reiniciarRitmo(): void {
  detector.reiniciar()
  compasso.reiniciar()
  pendentes = []
  ultimaBatida = -Infinity
}

export function definirTocando(valor: boolean): void {
  if (!valor) reiniciarRitmo()
  tocando = valor
  acordar()
}

function latenciaSaida(): number {
  const contexto = analisador?.context as AudioContext | undefined
  return (contexto?.baseLatency ?? 0) + (contexto?.outputLatency ?? 0)
}

function passo(instante: number): void {
  quadro = null
  const dt = ultimoInstante ? Math.min(0.1, (instante - ultimoInstante) / 1000) : 1 / 60
  ultimoInstante = instante
  const agora = instante / 1000

  let grave = 0
  let medio = 0
  let batida = false
  function acender(forca: number, horaNoAudio: number) {
    envelope.disparar(forca)
    batida = true
    ultimaBatida = horaNoAudio
  }

  if (tocando && analisador && espectro) {
    analisador.getFloatFrequencyData(espectro)
    grave = energiaDb(espectro, GRAVE)
    medio = energiaDb(espectro, MEDIO)
    const atraso = atrasoVisual(latenciaSaida())

    const analise = detector.analisar(espectro, agora)
    if (analise) {
      const noAudio = agora - ATRASO_DETECCAO_S
      compasso.registrarFluxo(noAudio, analise.fluxo)
      if (analise.ataque) {
        const ataque = { t: noAudio, forca: analise.ataque.forca }
        compasso.registrarAtaque(ataque)
        if (!compasso.travado()) pendentes.push({ t: noAudio + atraso, forca: ataque.forca })
      }
    }

    if (compasso.travado()) {
      // Grade travada: as batidas são previstas e acendem na hora certa, sem esperar a detecção.
      pendentes = []
      const periodo = compasso.periodo
      const prevista = compasso.proxima(Math.max(agora - atraso - TOLERANCIA_ATRASO_S, ultimaBatida + periodo / 2))
      if (prevista + atraso <= agora) acender(compasso.forca, prevista)
    } else if (pendentes.length > 0) {
      // Sem grade: cada ataque detectado acende (adiado só se a saída de áudio for lenta, como no Bluetooth).
      const restantes: Ataque[] = []
      for (const p of pendentes) {
        if (p.t <= agora) acender(p.forca, p.t - atraso)
        else restantes.push(p)
      }
      pendentes = restantes
    }
  }

  const pulso = envelope.avancar(dt)
  const nivel = atual.nivel + (grave - atual.nivel) * (1 - Math.exp(-dt / CONSTANTE_NIVEL_S))
  atual = { grave, medio, nivel: nivel < 0.002 ? 0 : nivel, pulso, batida }

  let continuar = tocando || pulso > 0 || atual.nivel > 0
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
