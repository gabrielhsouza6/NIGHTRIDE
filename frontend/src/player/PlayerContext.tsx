import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { marcarEscutaCompleta, registrarReproducao, urlAudio } from '../api/musicas'
import { recomendarContinuacao } from '../api/recomendacoes'
import { lerSessao } from '../api/sessao'
import type { MusicaResumo } from '../api/tipos'
import { anterior as anteriorNaFila, continuarCom, deveRegistrar, proxima as proximaNaFila, type Fila } from './fila'
import { avancarEscuta, escutaCompleta, escutaNova, saltarEscuta, type Escuta } from './escuta'
import { definirAnalisador, definirTocando, reiniciarRitmo, TAMANHO_FFT } from './ritmo'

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
  /** A fila está na última música e as sugestões para continuar ainda não chegaram. */
  procurandoSugestoes: boolean
}

/** Quantas sugestões entram de cada vez quando a fila acaba. */
const SUGESTOES = 5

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
  /** Quanto desta música foi realmente ouvido (saltos não contam). */
  const escutaRef = useRef<Escuta>(escutaNova())
  /** Id da reprodução registrada nesta música (null se falhou), para marcar a escuta completa depois. */
  const registroRef = useRef<Promise<number | null> | null>(null)
  const completaMarcadaRef = useRef(false)
  const estadoRef = useRef<EstadoPlayer>('parado')
  /** O src atual falhou: o elemento não toca mais nada até a música ser recarregada. */
  const falhouRef = useRef(false)
  const temporizadorRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const contextoRef = useRef<AudioContext | null>(null)

  const [fila, setFila] = useState<Fila | null>(null)
  const [estado, setEstado] = useState<EstadoPlayer>('parado')
  const [posicao, setPosicao] = useState(0)
  const [duracao, setDuracao] = useState(0)
  const [mensagemErro, setMensagemErro] = useState<string | null>(null)
  /** Fila (ids) para a qual a sugestão já foi pedida / já respondeu. Evita pedir duas vezes e mostra a espera. */
  const sugestaoPedida = useRef<string | null>(null)
  const [sugestaoRespondida, setSugestaoRespondida] = useState<string | null>(null)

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
        // Sem suavização do próprio analisador: ela borra o começo do bumbo e atrasa a batida.
        // A suavização que importa (pulso e nível) é feita em ritmo.ts.
        analisador.smoothingTimeConstant = 0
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
      escutaRef.current = escutaNova()
      registroRef.current = null
      completaMarcadaRef.current = false
      falhouRef.current = false
      setPosicao(0)
      setDuracao(0)
      setMensagemErro(null)
      setEstado('carregando')
      reiniciarRitmo()
      audio.src = urlAudio(nova.itens[nova.indice].id)
      iniciarReproducao()
    },
    [cancelarPulo, definirFila, iniciarReproducao],
  )

  const irPara = useCallback(
    (indice: number) => {
      const atual = filaRef.current
      if (!atual || indice < 0 || indice >= atual.itens.length) return
      carregar({ ...atual, indice })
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
    } else if (audio.ended || audio.error || falhouRef.current) {
      // Terminou, ou falhou e a fila acabou: o src do elemento está morto, recarrega a música.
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
    escutaRef.current = saltarEscuta(escutaRef.current)
    // Saltar muda a hora das batidas: a grade antiga não vale mais.
    reiniciarRitmo()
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
      escutaRef.current = escutaNova()
      registroRef.current = null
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
    estadoRef.current = estado
    definirTocando(estado === 'tocando')
  }, [estado])

  function registrarSePreciso(posicaoAtual: number, duracaoTotal: number) {
    const atual = filaRef.current
    if (!atual || !deveRegistrar(posicaoAtual, duracaoTotal, registradoRef.current)) return
    registradoRef.current = true
    if (lerSessao() === null) return
    // Registrar é secundário: nunca interrompe a reprodução.
    registroRef.current = registrarReproducao(atual.itens[atual.indice].id).catch(() => null)
  }

  /** Marca a escuta completa uma vez por carga, depois que o registro devolver o id da reprodução. */
  function marcarCompletaSePreciso(posicaoAtual: number, duracaoTotal: number) {
    if (estadoRef.current === 'tocando') {
      escutaRef.current = avancarEscuta(escutaRef.current, posicaoAtual)
    } else {
      // Pausado ou carregando: o tempo que passa não é escuta e o próximo avanço parte de um ponto novo.
      escutaRef.current = saltarEscuta(escutaRef.current)
    }
    if (completaMarcadaRef.current || !escutaCompleta(escutaRef.current, duracaoTotal)) return
    if (lerSessao() === null || !filaRef.current) return
    completaMarcadaRef.current = true
    // Música curta: os 90% chegam antes dos 30 s / fim, então registra agora para ter o id.
    registrarSePreciso(duracaoTotal, duracaoTotal)
    registroRef.current
      ?.then((id) => (id === null ? undefined : marcarEscutaCompleta(id)))
      .catch(() => {})
  }

  function aoAtualizarTempo() {
    const audio = audioRef.current
    if (!audio || !filaRef.current) return
    const pos = numeroFinito(audio.currentTime)
    setPosicao(pos)
    const total = numeroFinito(audio.duration)
    registrarSePreciso(pos, total)
    marcarCompletaSePreciso(pos, total)
  }

  function aoMudarDuracao() {
    const audio = audioRef.current
    if (audio) setDuracao(numeroFinito(audio.duration))
  }

  function aoFalhar() {
    // Sem fila não há o que pular (ex.: o src foi removido ao sair da conta).
    if (!filaRef.current) return
    cancelarPulo()
    falhouRef.current = true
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

  // Fila acabando: quando a última música começa a tocar, pede sugestões pelo que foi ouvido e as põe no fim,
  // para a música não parar. Uma vez por fila (a chave é a lista de ids); exige sessão; falha só deixa a fila acabar.
  useEffect(() => {
    if (!fila || estado !== 'tocando' || fila.indice < fila.itens.length - 1 || lerSessao() === null) return
    const ids = fila.itens.map((m) => m.id)
    const chave = ids.join(',')
    if (sugestaoPedida.current === chave) return
    sugestaoPedida.current = chave
    const pedidaPara = fila.itens
    recomendarContinuacao(ids.slice(0, fila.indice + 1), ids, SUGESTOES)
      .then((r) => {
        const agora = filaRef.current
        // A fila mudou enquanto esperava (outra música escolhida): a sugestão não vale mais.
        if (agora && agora.itens === pedidaPara) definirFila(continuarCom(agora, r.musicas))
      })
      .catch(() => {})
      .finally(() => setSugestaoRespondida(chave))
  }, [fila, estado, definirFila])

  const atual = fila ? fila.itens[fila.indice] : null
  const chaveFila = fila ? fila.itens.map((m) => m.id).join(',') : ''
  const procurandoSugestoes =
    fila !== null && fila.indice === fila.itens.length - 1 && lerSessao() !== null && sugestaoRespondida !== chaveFila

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
      procurandoSugestoes,
    }),
    [atual, estado, posicao, duracao, fila, mensagemErro, tocar, alternar, avancar, anterior, irPara, buscar, procurandoSugestoes],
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
