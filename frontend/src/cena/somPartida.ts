/*
 * O ônibus dando a partida, sintetizado com Web Audio (sem arquivo de som):
 *   0 a 0,75 s  motor de arranque: ruído filtrado em pulsos (cada compressão do cilindro) e o zumbido do motor elétrico;
 *   0,78 s      o motor pega: um baque grave;
 *   0,8 a 1,3 s acelerada curta;
 *   até ~2,6 s  marcha lenta de diesel, grave e trêmula, sumindo.
 * Tocado ao entrar na conta. O contexto é criado no clique (os navegadores só liberam som num gesto) e fechado no fim.
 */

type Partida = { tocar(): void; descartar(): void }

const NADA: Partida = { tocar() {}, descartar() {} }
const VOLUME = 0.38
const DURACAO_S = 2.8

/** Cria o som já no clique; `tocar` quando o login der certo, `descartar` se não der. */
export function prepararPartida(): Partida {
  const Contexto = typeof window !== 'undefined' ? window.AudioContext : undefined
  if (!Contexto) return NADA
  let ctx: AudioContext
  try {
    ctx = new Contexto()
  } catch {
    return NADA
  }
  ctx.resume().catch(() => {})
  let usado = false
  const fechar = () => ctx.close().catch(() => {})
  return {
    tocar() {
      if (usado) return
      usado = true
      try {
        agendar(ctx)
        setTimeout(fechar, (DURACAO_S + 0.4) * 1000)
      } catch {
        fechar()
      }
    },
    descartar() {
      if (usado) return
      usado = true
      fechar()
    },
  }
}

function ruidoBranco(ctx: AudioContext, segundos: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * segundos), ctx.sampleRate)
  const dados = buffer.getChannelData(0)
  for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1
  return buffer
}

function agendar(ctx: AudioContext): void {
  const t0 = ctx.currentTime + 0.05
  const saida = ctx.createGain()
  saida.gain.value = VOLUME
  saida.connect(ctx.destination)
  const ruido = ruidoBranco(ctx, 1)

  // 1. Arranque: ruído em banda média, em 7 pulsos (~9 por segundo), cada vez mais rápidos.
  const arranque = ctx.createBufferSource()
  arranque.buffer = ruido
  arranque.loop = true
  const bandaArranque = ctx.createBiquadFilter()
  bandaArranque.type = 'bandpass'
  bandaArranque.frequency.value = 420
  bandaArranque.Q.value = 0.9
  const pulsos = ctx.createGain()
  pulsos.gain.setValueAtTime(0, t0)
  let t = t0
  for (let i = 0; i < 7; i++) {
    const passo = 0.12 - i * 0.006
    pulsos.gain.setValueAtTime(0.15, t)
    pulsos.gain.linearRampToValueAtTime(0.9, t + 0.02)
    pulsos.gain.linearRampToValueAtTime(0.2, t + passo * 0.8)
    t += passo
  }
  pulsos.gain.linearRampToValueAtTime(0, t + 0.05)
  arranque.connect(bandaArranque).connect(pulsos).connect(saida)
  arranque.start(t0)
  arranque.stop(t + 0.1)

  // Zumbido do motor de arranque por baixo dos pulsos.
  const zumbido = ctx.createOscillator()
  zumbido.type = 'sawtooth'
  zumbido.frequency.setValueAtTime(110, t0)
  zumbido.frequency.linearRampToValueAtTime(150, t)
  const filtroZumbido = ctx.createBiquadFilter()
  filtroZumbido.type = 'lowpass'
  filtroZumbido.frequency.value = 600
  const volumeZumbido = ctx.createGain()
  volumeZumbido.gain.setValueAtTime(0, t0)
  volumeZumbido.gain.linearRampToValueAtTime(0.12, t0 + 0.05)
  volumeZumbido.gain.linearRampToValueAtTime(0, t + 0.05)
  zumbido.connect(filtroZumbido).connect(volumeZumbido).connect(saida)
  zumbido.start(t0)
  zumbido.stop(t + 0.1)

  // 2. O motor pega: baque grave e curto.
  const pega = t + 0.03
  const baque = ctx.createBufferSource()
  baque.buffer = ruido
  const graveBaque = ctx.createBiquadFilter()
  graveBaque.type = 'lowpass'
  graveBaque.frequency.value = 160
  const volumeBaque = ctx.createGain()
  volumeBaque.gain.setValueAtTime(0, pega)
  volumeBaque.gain.linearRampToValueAtTime(1.4, pega + 0.015)
  volumeBaque.gain.exponentialRampToValueAtTime(0.001, pega + 0.18)
  baque.connect(graveBaque).connect(volumeBaque).connect(saida)
  baque.start(pega)
  baque.stop(pega + 0.2)

  // 3. Diesel: fundamental grave e um harmônico, abafados; acelera e volta à marcha lenta.
  const motor = ctx.createGain()
  const fundamental = ctx.createOscillator()
  fundamental.type = 'sawtooth'
  const harmonico = ctx.createOscillator()
  harmonico.type = 'square'
  for (const [osc, mult] of [
    [fundamental, 1],
    [harmonico, 2],
  ] as const) {
    osc.frequency.setValueAtTime(30 * mult, pega)
    osc.frequency.linearRampToValueAtTime(56 * mult, pega + 0.45)
    osc.frequency.exponentialRampToValueAtTime(36 * mult, pega + 1.1)
  }
  const volumeHarmonico = ctx.createGain()
  volumeHarmonico.gain.value = 0.35
  fundamental.connect(motor)
  harmonico.connect(volumeHarmonico).connect(motor)

  const abafar = ctx.createBiquadFilter()
  abafar.type = 'lowpass'
  abafar.Q.value = 4
  abafar.frequency.setValueAtTime(220, pega)
  abafar.frequency.linearRampToValueAtTime(520, pega + 0.45)
  abafar.frequency.exponentialRampToValueAtTime(260, pega + 1.1)

  // Tremor das explosões: o volume oscila na frequência de ignição (mais rápido na acelerada).
  const tremor = ctx.createGain()
  tremor.gain.value = 0.65
  const ignicao = ctx.createOscillator()
  ignicao.frequency.setValueAtTime(12, pega)
  ignicao.frequency.linearRampToValueAtTime(22, pega + 0.45)
  ignicao.frequency.linearRampToValueAtTime(10, pega + 1.1)
  const profundidade = ctx.createGain()
  profundidade.gain.value = 0.35
  ignicao.connect(profundidade).connect(tremor.gain)

  const envoltoria = ctx.createGain()
  const fim = t0 + DURACAO_S
  envoltoria.gain.setValueAtTime(0, pega)
  envoltoria.gain.linearRampToValueAtTime(0.9, pega + 0.06)
  envoltoria.gain.setValueAtTime(0.9, pega + 0.5)
  envoltoria.gain.linearRampToValueAtTime(0.6, pega + 1.1)
  envoltoria.gain.linearRampToValueAtTime(0, fim)

  motor.connect(abafar).connect(tremor).connect(envoltoria).connect(saida)
  for (const osc of [fundamental, harmonico, ignicao]) {
    osc.start(pega)
    osc.stop(fim + 0.05)
  }
}
