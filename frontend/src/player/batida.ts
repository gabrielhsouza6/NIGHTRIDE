/*
 * As três peças do pulso das luzes, puras e testáveis (o laço que as liga ao áudio fica em ritmo.ts):
 *
 * 1. DetectorDeAtaques: mede, a cada passo, quanto o grave (bumbo, baixo) subiu em dB (o "fluxo") e marca os
 *    ataques fortes, com limiar que se adapta à música. Em dB porque a diferença em dB é razão: vale igual em
 *    música alta e baixa.
 * 2. Compasso: acha o andamento pela autocorrelação do fluxo dos últimos 6 s (em que período o fluxo se repete) e a
 *    fase por um pente sobre as últimas batidas. É o método clássico dos rastreadores de batida: nota fora do tempo
 *    (baixo sincopado, contratempo) não estraga, porque o que se repete é o compasso. Com a grade travada, as batidas
 *    são previstas e chegam na hora, mesmo quando um bumbo não é detectado.
 * 3. Envelope: transforma cada batida em luz. Sobe em ~3 quadros e apaga em ~0,26 s, como uma lâmpada.
 */

/** Um ataque: quando aconteceu (s) e quão forte (0,6 a 1). */
export type Ataque = { t: number; forca: number }

/** Resultado de um passo de análise: o fluxo do grave e, se houve, o ataque. */
export type Analise = { fluxo: number; ataque: Ataque | null }

// ---------- 1. Ataques ----------

/** Faixas do grave com fftSize 1024 (~43 Hz cada a 44,1 kHz): 43 a 215 Hz. */
const GRAVE_INICIO = 1
const GRAVE_FIM = 5
const PISO_DB = -100
/** Abaixo disso o grave é silêncio ou ruído: nada de ataque. */
const PORTAO_DB = -65
/** Passo mínimo entre análises: em telas de 120/144 Hz, analisar todo quadro mudaria a escala do fluxo. */
const PASSO_MIN_S = 0.012
/** ~1 s de histórico do fluxo (a 60 análises por segundo). */
const HISTORICO = 64
/** O ataque precisa passar a média em K desvios. */
const K_DESVIOS = 1.8
/** Fluxo mínimo (dB somados nas 4 faixas): oscilações de uma nota sustentada não contam. */
const FLUXO_MIN = 8
/** Dois ataques a menos de 0,2 s viram um só (300 batidas por minuto é o teto). */
const REFRATARIO_S = 0.2

export class DetectorDeAtaques {
  private anterior = new Float32Array(GRAVE_FIM - GRAVE_INICIO)
  private atual = new Float32Array(GRAVE_FIM - GRAVE_INICIO)
  private temAnterior = false
  private historico: number[] = []
  private ultimaAnalise = -Infinity
  private ultimoAtaque = -Infinity

  reiniciar(): void {
    this.temAnterior = false
    this.historico = []
    this.ultimaAnalise = -Infinity
    this.ultimoAtaque = -Infinity
  }

  /**
   * `db`: espectro em dB (AnalyserNode.getFloatFrequencyData); `t`: agora, em segundos.
   * Devolve null quando é cedo demais para um novo passo (telas de taxa alta).
   */
  analisar(db: ArrayLike<number>, t: number): Analise | null {
    if (t - this.ultimaAnalise < PASSO_MIN_S) return null
    this.ultimaAnalise = t

    let fluxo = 0
    let maior = PISO_DB
    for (let k = GRAVE_INICIO; k < GRAVE_FIM; k++) {
      const bruto = db[k]
      const v = Number.isFinite(bruto) ? Math.max(bruto, PISO_DB) : PISO_DB
      const i = k - GRAVE_INICIO
      if (this.temAnterior) fluxo += Math.max(0, v - this.anterior[i])
      this.atual[i] = v
      if (v > maior) maior = v
    }
    const usado = this.anterior
    this.anterior = this.atual
    this.atual = usado
    const primeira = !this.temAnterior
    this.temAnterior = true
    if (primeira) return { fluxo: 0, ataque: null }

    if (maior < PORTAO_DB) {
      this.guardar(0)
      return { fluxo: 0, ataque: null }
    }
    const limiar = this.historico.length >= 8 ? limiarDe(this.historico) : FLUXO_MIN * 2
    this.guardar(fluxo)
    if (fluxo <= limiar || fluxo < FLUXO_MIN || t - this.ultimoAtaque < REFRATARIO_S) return { fluxo, ataque: null }

    this.ultimoAtaque = t
    const excesso = (fluxo - limiar) / Math.max(limiar, FLUXO_MIN)
    return { fluxo, ataque: { t, forca: 0.6 + 0.4 * Math.min(1, excesso) } }
  }

  private guardar(fluxo: number): void {
    this.historico.push(fluxo)
    if (this.historico.length > HISTORICO) this.historico.shift()
  }
}

function limiarDe(valores: number[]): number {
  let soma = 0
  for (const v of valores) soma += v
  const media = soma / valores.length
  let variancia = 0
  for (const v of valores) variancia += (v - media) ** 2
  return media + K_DESVIOS * Math.sqrt(variancia / valores.length)
}

// ---------- 2. Compasso ----------

/** O fluxo é guardado em caixas de 10 ms (a análise vem em passos irregulares, um por quadro). */
const CAIXA_S = 0.01
/** Janela usada para o andamento. */
const JANELA_S = 6
/** Só estima com pelo menos isto de música. */
const MINIMO_S = 4
/** Reestima 4 vezes por segundo (a autocorrelação custa ~40 mil multiplicações). */
const INTERVALO_ESTIMATIVA_S = 0.25
/** Períodos possíveis: 200 a 60 batidas por minuto, em caixas. */
const ATRASO_MIN = Math.round(0.3 / CAIXA_S)
const ATRASO_MAX = Math.round(1 / CAIXA_S)
/** Trava com autocorrelação normalizada acima disto; solta abaixo do limite de baixo (histerese). */
const TRAVA_SOBE = 0.25
const TRAVA_DESCE = 0.15
/**
 * Quanto da diferença entre a grade atual e a nova estimativa é corrigido a cada estimativa (laço de fase).
 * Pouco e com teto: a fase estimada oscila dezenas de ms entre estimativas, e a grade deve ficar firme.
 */
const CORRECAO_FASE = 0.15
const PASSO_FASE_MAX_S = 0.015
const CORRECAO_PERIODO = 0.3
/** Ataque a até 60 ms de uma batida prevista conta como "a batida veio" (dá a força da próxima). */
const PERTO_S = 0.06

/** Preferência por andamentos perto de 120 bpm (como nos rastreadores clássicos): desempata dobro e metade. */
function preferencia(periodo: number): number {
  return Math.exp(-0.5 * (Math.log2(periodo / 0.5) / 1.0) ** 2)
}

export class Compasso {
  /** Segundos entre batidas; 0 sem grade. */
  periodo = 0
  /** 0 a 1: quanto o fluxo se repete no período (autocorrelação normalizada). */
  confianca = 0
  /** Força das batidas previstas: a média dos ataques que caíram nas últimas batidas. */
  forca = 0.75
  private fase = 0
  private trava = false
  private caixas: number[] = []
  private inicioCaixas = Number.NaN
  private ultimaEstimativa = -Infinity
  private forcas: number[] = []

  reiniciar(): void {
    this.periodo = 0
    this.confianca = 0
    this.forca = 0.75
    this.fase = 0
    this.trava = false
    this.caixas = []
    this.inicioCaixas = Number.NaN
    this.ultimaEstimativa = -Infinity
    this.forcas = []
    this.candidato = 0
    this.divergencias = 0
    this.saltos = 0
  }

  /** Um passo de análise: o fluxo do grave em `t`. */
  registrarFluxo(t: number, fluxo: number): void {
    if (Number.isNaN(this.inicioCaixas)) this.inicioCaixas = t
    const indice = Math.floor((t - this.inicioCaixas) / CAIXA_S)
    if (indice < 0) return
    while (this.caixas.length <= indice) this.caixas.push(0)
    this.caixas[indice] = Math.max(this.caixas[indice], fluxo)
    const excesso = this.caixas.length - Math.round(JANELA_S / CAIXA_S)
    if (excesso > 0) {
      this.caixas.splice(0, excesso)
      this.inicioCaixas += excesso * CAIXA_S
    }
    if (t - this.ultimaEstimativa >= INTERVALO_ESTIMATIVA_S) {
      this.ultimaEstimativa = t
      this.estimar()
    }
  }

  /** Um ataque detectado: se caiu perto de uma batida da grade, dá a força das próximas batidas previstas. */
  registrarAtaque(ataque: Ataque): void {
    if (!this.trava) return
    const batida = this.fase + Math.round((ataque.t - this.fase) / this.periodo) * this.periodo
    if (Math.abs(ataque.t - batida) > PERTO_S) return
    this.forcas.push(ataque.forca)
    if (this.forcas.length > 4) this.forcas.shift()
    this.forca = this.forcas.reduce((s, f) => s + f, 0) / this.forcas.length
  }

  travado(): boolean {
    return this.trava
  }

  /** A primeira batida prevista em `t` ou depois. Só tem sentido com a grade travada. */
  proxima(t: number): number {
    return this.fase + Math.ceil((t - this.fase) / this.periodo - 1e-9) * this.periodo
  }

  private estimar(): void {
    const n = this.caixas.length
    if (n * CAIXA_S < MINIMO_S) return

    // Fluxo suavizado (±20 ms): a hora de cada passo varia com o quadro.
    const x = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      x[i] = 0.25 * (this.caixas[i - 1] ?? 0) + 0.5 * this.caixas[i] + 0.25 * (this.caixas[i + 1] ?? 0)
    }
    let media = 0
    for (let i = 0; i < n; i++) media += x[i]
    media /= n
    const y = new Float64Array(n)
    let energia = 0
    for (let i = 0; i < n; i++) {
      y[i] = x[i] - media
      energia += y[i] * y[i]
    }
    if (energia <= 1e-9) {
      // Grave parado (silêncio, só pads): não há batida para seguir.
      this.trava = false
      this.confianca = 0
      return
    }

    // Autocorrelação normalizada em cada período possível.
    const r = new Float64Array(ATRASO_MAX + 2)
    for (let atraso = ATRASO_MIN - 1; atraso <= ATRASO_MAX + 1; atraso++) {
      let soma = 0
      for (let i = 0; i + atraso < n; i++) soma += y[i] * y[i + atraso]
      r[atraso] = soma / energia
    }
    const melhorPor = (peso: (periodo: number) => number): number => {
      let melhor = ATRASO_MIN
      let melhorNota = -Infinity
      for (let atraso = ATRASO_MIN; atraso <= ATRASO_MAX; atraso++) {
        const nota = r[atraso] * peso(atraso * CAIXA_S)
        if (nota > melhorNota) {
          melhorNota = nota
          melhor = atraso
        }
      }
      return melhor
    }

    // Estado livre: o melhor período de todos, com a preferência de andamento.
    const livre = melhorPor(preferencia)
    const periodoLivre = refinar(r, livre)

    if (!this.trava) {
      this.confianca = Math.max(0, r[livre])
      if (this.confianca < TRAVA_SOBE) {
        this.candidato = 0
        return
      }
      // Trava só quando o mesmo andamento aparece em duas estimativas seguidas.
      if (this.candidato > 0 && Math.abs(periodoLivre - this.candidato) <= this.candidato * 0.05) {
        this.trava = true
        this.periodo = periodoLivre
        this.fase = batidaPeloPente(x, periodoLivre, this.inicioCaixas).tempo
        this.divergencias = 0
        this.saltos = 0
      } else {
        this.candidato = periodoLivre
      }
      return
    }

    // Estado de contexto: só períodos perto do atual. O compasso não salta para o dobro, a metade ou a
    // subdivisão a cada estimativa, que era o que fazia as batidas tropeçarem.
    const atual = this.periodo
    const contexto = melhorPor((p) => Math.exp(-0.5 * ((p - atual) / (0.05 * atual)) ** 2))
    const periodoContexto = refinar(r, contexto)
    this.confianca = Math.max(0, r[contexto])
    if (this.confianca < TRAVA_DESCE) {
      this.trava = false
      this.candidato = 0
      this.forcas = []
      this.forca = 0.75
      return
    }

    // Troca de andamento só quando um período sem parentesco com o atual vence com folga por ~1 s seguido.
    const diverge =
      Math.abs(periodoLivre - atual) > atual * 0.08 && !aparentado(periodoLivre, atual) && r[livre] > r[contexto] * 1.3
    this.divergencias = diverge ? this.divergencias + 1 : 0
    if (this.divergencias >= 4) {
      this.periodo = periodoLivre
      this.fase = batidaPeloPente(x, periodoLivre, this.inicioCaixas).tempo
      this.divergencias = 0
      this.saltos = 0
      return
    }

    // Corrige devagar período e fase (laço de fase), para as batidas não pularem.
    this.periodo += CORRECAO_PERIODO * (periodoContexto - this.periodo)
    const recente = batidaPeloPente(x, this.periodo, this.inicioCaixas)
    const k = Math.round((recente.tempo - this.fase) / this.periodo)
    const erro = recente.tempo - (this.fase + k * this.periodo)
    this.fase += k * this.periodo
    if (Math.abs(erro) > this.periodo * 0.25) {
      // Erro grande costuma ser o pente alternando entre bumbo e caixa (ou o contratempo): a grade só salta
      // quando a fase nova é bem mais forte que a atual (25%) por ~1 s seguido, sempre para o mesmo lado.
      const fimCaixas = this.inicioCaixas + x.length * CAIXA_S
      const atualNaGrade = this.fase + Math.floor((fimCaixas - CAIXA_S / 2 - this.fase) / this.periodo) * this.periodo
      const notaAtual = penteEm(x, this.periodo, this.inicioCaixas, atualNaGrade)
      const forte = recente.nota > notaAtual * 1.25
      this.saltos = forte && Math.sign(erro) === Math.sign(this.saltos) ? this.saltos + Math.sign(erro) : forte ? Math.sign(erro) : 0
      if (Math.abs(this.saltos) >= 4) {
        this.fase += erro
        this.saltos = 0
      }
      return
    }
    this.saltos = 0
    this.fase += Math.max(-PASSO_FASE_MAX_S, Math.min(PASSO_FASE_MAX_S, CORRECAO_FASE * erro))
  }

  private candidato = 0
  private divergencias = 0
  private saltos = 0
}

/** Interpolação parabólica em volta do pico: período com precisão melhor que a caixa de 10 ms. */
function refinar(r: Float64Array, atraso: number): number {
  const a = r[atraso - 1]
  const b = r[atraso]
  const c = r[atraso + 1]
  const curvatura = a - 2 * b + c
  const ajuste = curvatura < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / curvatura)) : 0
  return (atraso + ajuste) * CAIXA_S
}

/** Dois períodos da mesma música em níveis diferentes do compasso (dobro, metade, 3 para 2...). */
function aparentado(a: number, b: number): boolean {
  const razao = a / b
  return [0.5, 2, 1 / 3, 3, 2 / 3, 1.5].some((m) => Math.abs(razao / m - 1) <= 0.06)
}

/** Força do pente: o fluxo somado nas últimas 8 batidas de uma grade, a partir da caixa `f` contada do fim. */
function pente(x: Float64Array, periodo: number, f: number): number {
  let soma = 0
  for (let k = 0; k < 8; k++) {
    const i = x.length - 1 - f - Math.round((k * periodo) / CAIXA_S)
    if (i >= 0) soma += x[i] * 0.9 ** k
  }
  return soma
}

/** A batida mais recente (e a força do pente nela): onde o fluxo das últimas 8 batidas bate mais forte. */
function batidaPeloPente(x: Float64Array, periodo: number, inicio: number): { tempo: number; nota: number } {
  const passos = Math.max(1, Math.round(periodo / CAIXA_S))
  let melhorFase = 0
  let melhorPente = -Infinity
  for (let f = 0; f < passos; f++) {
    const nota = pente(x, periodo, f)
    if (nota > melhorPente) {
      melhorPente = nota
      melhorFase = f
    }
  }
  return { tempo: inicio + (x.length - 1 - melhorFase + 0.5) * CAIXA_S, nota: melhorPente }
}

/** Força do pente na grade que passa pela batida `tempo` (com ±20 ms de folga). */
function penteEm(x: Float64Array, periodo: number, inicio: number, tempo: number): number {
  const f = x.length - 1 - Math.round((tempo - inicio) / CAIXA_S - 0.5)
  let melhor = 0
  for (let d = -2; d <= 2; d++) if (f + d >= 0) melhor = Math.max(melhor, pente(x, periodo, f + d))
  return melhor
}

// ---------- 3. Envelope ----------

/** Constante de subida: ~3 quadros a 60 Hz até perto do pico. */
const SUBIDA_S = 0.018
/** Constante de queda: a luz apaga como lâmpada, não como pisca-pisca. */
const QUEDA_S = 0.26
/** Com estas constantes o pico natural é ~82% do alvo; o ganho devolve o pico à força da batida. */
const GANHO = 1.22
/** Tempo do disparo até o pico (para adiantar o disparo e o pico coincidir com o som). */
export const PICO_ENVELOPE_S = 0.045

export class Envelope {
  private alvo = 0
  private valor = 0

  disparar(forca: number): void {
    this.alvo = Math.max(this.alvo, forca * GANHO)
  }

  /** Avança `dt` segundos e devolve o brilho (0 a 1). Contínuo: nunca salta de 0 para 1 num quadro. */
  avancar(dt: number): number {
    const passo = Math.max(0, dt)
    this.alvo *= Math.exp(-passo / QUEDA_S)
    if (this.valor < this.alvo) this.valor += (this.alvo - this.valor) * (1 - Math.exp(-passo / SUBIDA_S))
    else this.valor = this.alvo
    if (this.valor < 0.002 && this.alvo < 0.002) {
      this.valor = 0
      this.alvo = 0
    }
    return Math.min(1, this.valor)
  }

  reiniciar(): void {
    this.alvo = 0
    this.valor = 0
  }
}
