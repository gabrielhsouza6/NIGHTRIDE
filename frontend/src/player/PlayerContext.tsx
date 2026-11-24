import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { registrarReproducao, urlAudio } from '../api/musicas'
import { lerSessao } from '../api/sessao'
import type { MusicaResumo } from '../api/tipos'
import { anterior as anteriorNaFila, deveRegistrar, proxima as proximaNaFila, type Fila } from './fila'
import { definirAnalisador, definirTocando, TAMANHO_FFT } from './ritmo'

export type EstadoPlayer = 'parado' | 'carregando' | 'tocando' | 'pausado' | 'erro'

type PlayerValor = {
  atual: MusicaResumo | null
  estado: EstadoPlayer
  posicao: number
  duracao: number
  fila: Fila | null
  /** Só preenchida no estado 'erro'. */
  mensagemErro: string | null
  tocar(musica: MusicaResumo, lista?: MusicaResumo[]): void
  alternar(): void
  proxima(): void
  anterior(): void
  /** Pula para a música deste índice da fila (as "próximas paradas"). */
  irPara(indice: number): void
  /** Vai para a posição absoluta, em segundos. */
  buscar(segundos: number): void
}

const MENSAGEM_ERRO = 'Não foi possível tocar esta música agora.'
const ESPERA_PULAR_MS = 3000

const PlayerContext = createContext<PlayerValor | null>(null)

function numeroFinito(n: number): number {
  return Number.isFinite(n) ? n : 0
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const filaRef = useRef<Fila | null>(null)
  const registradoRef = useRef(false)
  const temporizadorRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const contextoRef = useRef<AudioContext | null>(null)

  const [fila, setFila] = useState<Fila | null>(null)
  const [estado, setEstado] = useState<EstadoPlayer>('parado')
  const [posicao, setPosicao] = useState(0)
  const [duracao, setDuracao] = useState(0)
  const [mensagemErro, setMensagemErro] = useState<string | null>(null)

  const definirFila = useCallback((nova: Fila | null) => {
    filaRef.current = nova
    setFila(nova)
  }, [])

  const cancelarPulo = useCallback(() => {
    if (temporizadorRef.current !== null) {
      clearTimeout(temporizadorRef.current)
      temporizadorRef.current = null
    }
  }, [])

  /**
   * Liga o <audio> ao analisador que faz as luzes pulsarem. Os navegadores só deixam criar o AudioContext
   * num gesto do usuário, por isso é chamado ao tocar/alternar. Depois de ligado, o som passa pelo contexto;
   * o áudio vem sempre da nossa origem (/api), então o analisador pode lê-lo.
   */
  const ligarAnalise = useCallback(() => {
    const audio = audioRef.current
    const Contexto = typeof window !== 'undefined' ? window.AudioContext : undefined
    if (!audio || !Contexto) return
    try {
      if (!contextoRef.current) {
        const contexto = new Contexto()
        const fonte = contexto.createMediaElementSource(audio)
        const analisador = contexto.createAnalyser()
        analisador.fftSize = TAMANHO_FFT
        analisador.smoothingTimeConstant = 0.6
        fonte.connect(analisador)
        analisador.connect(contexto.destination)
        contextoRef.current = contexto
        definirAnalisador(analisador)
      }
      if (contextoRef.current.state === 'suspended') contextoRef.current.resume().catch(() => {})
    } catch {
      // Sem análise as luzes não pulsam, mas a música toca normalmente.
    }
  }, [])

  const iniciarReproducao = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    ligarAnalise()
    Promise.resolve(audio.play()).catch((e: unknown) => {
      // AbortError: outra música assumiu o elemento. Qualquer outra recusa (autoplay) deixa pausado.
      if (e instanceof DOMException && e.name === 'AbortError') return
      // Num erro de carga o navegador dispara 'error' e também rejeita play(): não rebaixa o 'erro'.
      setEstado((atual) => (atual === 'erro' ? atual : 'pausado'))
    })
  }, [ligarAnalise])

  /** Troca o áudio para a música do índice atual da fila e começa a tocar. */
  const carregar = useCallback(
    (nova: Fila) => {
      const audio = audioRef.current
      if (!audio) return
      cancelarPulo()
      definirFila(nova)
      registradoRef.current = false
      setPosicao(0)
      setDuracao(0)
      setMensagemErro(null)
      setEstado('carregando')
      audio.src = urlAudio(nova.itens[nova.indice].id)
      iniciarReproducao()
    },
    [cancelarPulo, definirFila, iniciarReproducao],
  )

  const irPara = useCallback(
    (indice: number) => {
      const atual = filaRef.current
      if (!atual || indice < 0 || indice >= atual.itens.length) return
      carregar({ itens: atual.itens, indice })
    },
    [carregar],
  )

  const parar = useCallback(() => {
    cancelarPulo()
    audioRef.current?.pause()
    setMensagemErro(null)
    setEstado('parado')
  }, [cancelarPulo])

  const avancar = useCallback(() => {
    const atual = filaRef.current
    if (!atual) return
    const seguinte = proximaNaFila(atual)
    if (seguinte) carregar(seguinte)
    else parar()
  }, [carregar, parar])

  const tocar = useCallback(
    (musica: MusicaResumo, lista?: MusicaResumo[]) => {
      let nova: Fila
      if (lista) {
        const indice = lista.findIndex((m) => m.id === musica.id)
        nova = indice >= 0 ? { itens: lista, indice } : { itens: [musica, ...lista], indice: 0 }
      } else {
        nova = { itens: [musica], indice: 0 }
      }
      carregar(nova)
    },
    [carregar],
  )

  const alternar = useCallback(() => {
    const audio = audioRef.current
    const atual = filaRef.current
    if (!audio || !atual) return
    if (estado === 'erro') {
      carregar(atual)
    } else if (estado === 'tocando' || estado === 'carregando') {
      audio.pause()
      setEstado('pausado')
    } else if (audio.ended) {
      carregar(atual)
    } else {
      setEstado('carregando')
      iniciarReproducao()
    }
  }, [carregar, estado, iniciarReproducao])

  const anterior = useCallback(() => {
    const audio = audioRef.current
    const atual = filaRef.current
    if (!audio || !atual) return
    const r = anteriorNaFila(atual, numeroFinito(audio.currentTime))
    if (r.reiniciar) {
      audio.currentTime = 0
      setPosicao(0)
      if (estado === 'erro' || estado === 'parado') carregar(r.fila)
    } else {
      carregar(r.fila)
    }
  }, [carregar, estado])

  const buscar = useCallback((segundos: number) => {
    const audio = audioRef.current
    if (!audio || !filaRef.current) return
    const total = Number.isFinite(audio.duration) ? audio.duration : Infinity
    const destino = Math.min(Math.max(0, segundos), total)
    audio.currentTime = destino
    setPosicao(destino)
  }, [])

  // Sair da conta: para o som e esvazia a fila.
  useEffect(() => {
    function aoSair() {
      cancelarPulo()
      const audio = audioRef.current
      if (audio) {
        audio.pause()
        audio.removeAttribute('src')
      }
      definirFila(null)
      registradoRef.current = false
      setPosicao(0)
      setDuracao(0)
      setMensagemErro(null)
      setEstado('parado')
    }
    window.addEventListener('sessao:saiu', aoSair)
    return () => window.removeEventListener('sessao:saiu', aoSair)
  }, [cancelarPulo, definirFila])

  useEffect(() => cancelarPulo, [cancelarPulo])

  useEffect(() => {
    definirTocando(estado === 'tocando')
  }, [estado])

  function registrarSePreciso(posicaoAtual: number, duracaoTotal: number) {
    const atual = filaRef.current
    if (!atual || !deveRegistrar(posicaoAtual, duracaoTotal, registradoRef.current)) return
    registradoRef.current = true
    if (lerSessao() === null) return
    // Registrar é secundário: nunca interrompe a reprodução.
    registrarReproducao(atual.itens[atual.indice].id).catch(() => {})
  }

  function aoAtualizarTempo() {
    const audio = audioRef.current
    if (!audio || !filaRef.current) return
    const pos = numeroFinito(audio.currentTime)
    setPosicao(pos)
    registrarSePreciso(pos, numeroFinito(audio.duration))
  }

  function aoMudarDuracao() {
    const audio = audioRef.current
    if (audio) setDuracao(numeroFinito(audio.duration))
  }

  function aoFalhar() {
    // Sem fila não há o que pular (ex.: o src foi removido ao sair da conta).
    if (!filaRef.current) return
    cancelarPulo()
    setEstado('erro')
    setMensagemErro(MENSAGEM_ERRO)
    temporizadorRef.current = setTimeout(() => {
      temporizadorRef.current = null
      avancar()
    }, ESPERA_PULAR_MS)
  }

  function aoTerminar() {
    const audio = audioRef.current
    if (!audio || !filaRef.current) return
    registrarSePreciso(numeroFinito(audio.duration), numeroFinito(audio.duration))
    avancar()
  }

  function aoPausar() {
    const audio = audioRef.current
    // Pausa de fim de música ou de limpeza não é "pausado" pelo usuário.
    if (!audio || !filaRef.current || audio.ended) return
    setEstado((atual) => (atual === 'erro' ? atual : 'pausado'))
  }

  const atual = fila ? fila.itens[fila.indice] : null

  const valor = useMemo<PlayerValor>(
    () => ({
      atual,
      estado,
      posicao,
      duracao: duracao > 0 ? duracao : (atual?.duracaoSegundos ?? 0),
      fila,
      mensagemErro,
      tocar,
      alternar,
      proxima: avancar,
      anterior,
      irPara,
      buscar,
    }),
    [atual, estado, posicao, duracao, fila, mensagemErro, tocar, alternar, avancar, anterior, irPara, buscar],
  )

  return (
    <PlayerContext.Provider value={valor}>
      {children}
      <audio
        ref={audioRef}
        preload="metadata"
        hidden
        onPlaying={() => setEstado('tocando')}
        onWaiting={() => setEstado((e) => (e === 'tocando' ? 'carregando' : e))}
        onPause={aoPausar}
        onTimeUpdate={aoAtualizarTempo}
        onLoadedMetadata={aoMudarDuracao}
        onDurationChange={aoMudarDuracao}
        onEnded={aoTerminar}
        onError={aoFalhar}
      />
    </PlayerContext.Provider>
  )
}

export function usePlayer(): PlayerValor {
  const valor = useContext(PlayerContext)
  if (!valor) throw new Error('usePlayer deve ser usado dentro de PlayerProvider')
  return valor
}
