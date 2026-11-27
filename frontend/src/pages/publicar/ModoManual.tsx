import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from 'react'
import type { PalavraOuvida, VersoAlinhado } from './alinharLetra'
import {
  desfazer,
  editarTempo,
  faltando,
  irPara,
  iniciarMarcacao,
  marcar,
  problemasDeTempo,
  versosMarcados,
  type Marcacao,
  type PalavraMarcada,
} from './marcacao'
import estilos from './ModoManual.module.css'

type Props = {
  letra: string
  onLetra(letra: string): void
  /** URL do áudio (a criação e a liberação do object URL são de quem chama); `null` sem áudio escolhido. */
  audio: string | null
  /** Tempos de uma análise anterior (modelo) para começar com eles preenchidos. */
  temposIniciais?: PalavraOuvida[]
  /** Os versos com o tempo de cada palavra quando todas estão marcadas; `null` enquanto falta alguma. */
  /** `faltando` é quantas palavras ainda não têm tempo. */
  onMarcado(versos: VersoAlinhado[] | null, faltando: number): void
  /** As palavras que já têm tempo, a cada mudança (para guardar as marcas ao sair do modo e reaplicá-las ao voltar). */
  onMarcas?(tempos: PalavraOuvida[]): void
  erro?: string
}

const VOLTA_S = 5

/** "1:12": minutos e segundos inteiros. */
function relogio(segundos: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(segundos) ? segundos : 0))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Campos onde Espaço e Backspace são do campo, não da marcação. */
function ehCampoDeTexto(alvo: EventTarget): boolean {
  if (!(alvo instanceof HTMLElement)) return false
  if (alvo.isContentEditable || alvo instanceof HTMLTextAreaElement || alvo instanceof HTMLSelectElement) return true
  return alvo instanceof HTMLInputElement && !['range', 'button', 'checkbox', 'radio'].includes(alvo.type)
}

function comoOuvidas(m: Marcacao): PalavraOuvida[] {
  return m.palavras.flatMap((p) => (p.tempo === null ? [] : [{ texto: p.texto, inicio: p.tempo, fim: p.tempo }]))
}

type PlayerProps = {
  src: string | null
  audioRef: RefObject<HTMLAudioElement | null>
  /** Avisa que o jogador apertou Tocar e a música começou (o pai leva o foco ao botão de marcar). */
  onComecou(): void
  /** A duração do áudio quando o navegador a conhece; `null` enquanto não. */
  onDuracao(duracao: number | null): void
}

/** Player do arquivo escolhido. Guarda o relógio aqui dentro para a grade de palavras não redesenhar a cada quadro. */
function Player({ src, audioRef, onComecou, onDuracao }: PlayerProps) {
  const [tocando, setTocando] = useState(false)
  const [atual, setAtual] = useState(0)
  const [duracao, setDuracao] = useState(0)

  // Enquanto toca, a barra anda por quadro (o evento timeupdate só chega ~4 vezes por segundo).
  useEffect(() => {
    if (!tocando) return
    let quadro = requestAnimationFrame(function passo() {
      if (audioRef.current) setAtual(audioRef.current.currentTime)
      quadro = requestAnimationFrame(passo)
    })
    return () => cancelAnimationFrame(quadro)
  }, [tocando, audioRef])

  // Ao sair da tela o som para na hora, sem esperar o coletor de lixo levar o elemento.
  // O ref precisa ter identidade estável: uma função nova a cada render faria o React rodar a limpeza (e pausar)
  // a cada quadro.
  const prenderAudio = useCallback(
    (el: HTMLAudioElement | null) => {
      audioRef.current = el
      return () => {
        el?.pause()
        audioRef.current = null
      }
    },
    [audioRef],
  )

  function mudouDuracao(d: number) {
    setDuracao(d)
    onDuracao(Number.isFinite(d) && d > 0 ? d : null)
  }

  function ir(segundos: number) {
    const audio = audioRef.current
    if (!audio) return
    const limite = duracao > 0 ? duracao : Infinity
    audio.currentTime = Math.min(Math.max(0, segundos), limite)
    setAtual(audio.currentTime)
  }

  function alternar() {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      void audio.play()?.catch(() => setTocando(false))
      onComecou()
    } else audio.pause()
  }

  function naBarra(e: MouseEvent<HTMLDivElement>) {
    if (duracao <= 0) return
    const caixa = e.currentTarget.getBoundingClientRect()
    if (caixa.width <= 0) return
    ir(((e.clientX - caixa.left) / caixa.width) * duracao)
  }

  function teclaNaBarra(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      ir(atual + (e.key === 'ArrowRight' ? VOLTA_S : -VOLTA_S))
    }
  }

  const habilitado = src !== null
  const fracao = duracao > 0 ? Math.min(1, atual / duracao) : 0

  return (
    <div className={estilos.player}>
      {src && (
        <audio
          ref={prenderAudio}
          src={src}
          preload="metadata"
          onPlay={() => setTocando(true)}
          onPause={() => setTocando(false)}
          onEnded={() => setTocando(false)}
          onLoadedMetadata={(e) => mudouDuracao(e.currentTarget.duration)}
          onDurationChange={(e) => mudouDuracao(e.currentTarget.duration)}
          onTimeUpdate={(e) => setAtual(e.currentTarget.currentTime)}
        />
      )}
      <button
        type="button"
        className={estilos.tocar}
        aria-label={tocando ? 'Pausar' : 'Tocar'}
        disabled={!habilitado}
        onClick={alternar}
      >
        <span className={tocando ? estilos.iconePausa : estilos.iconeTocar} aria-hidden="true" />
      </button>
      <button type="button" className={estilos.voltar} disabled={!habilitado} onClick={() => ir(atual - VOLTA_S)}>
        − 5 s
      </button>
      <div
        className={estilos.trilho}
        role="slider"
        tabIndex={habilitado ? 0 : -1}
        aria-label="Posição na música"
        aria-valuemin={0}
        aria-valuemax={Math.floor(duracao)}
        aria-valuenow={Math.floor(atual)}
        aria-valuetext={`${relogio(atual)} de ${relogio(duracao)}`}
        aria-disabled={!habilitado}
        data-espaco="marcar"
        onClick={naBarra}
        onKeyDown={teclaNaBarra}
      >
        <i style={{ width: `${fracao * 100}%` }} />
      </div>
      <span className={estilos.tempo}>
        {relogio(atual)} / {relogio(duracao)}
      </span>
    </div>
  )
}

type CelulaProps = {
  indice: number
  palavra: PalavraMarcada
  proxima: boolean
  /** Marca que o servidor recusaria: antes da palavra anterior ou além do fim da música. */
  problema: 'antes' | 'alem' | null
  onIr(indice: number): void
  onEditar(indice: number, texto: string): void
}

function mostrarTempo(tempo: number | null): string {
  return tempo === null ? '' : tempo.toFixed(2)
}

/** Uma palavra e a caixa dos seus segundos. Memoizada: marcar uma palavra só redesenha as que mudaram. */
const Celula = memo(function Celula({ indice, palavra, proxima, problema, onIr, onEditar }: CelulaProps) {
  const idMotivo = useId()
  // Rascunho só enquanto a caixa tem foco; fora dela a caixa mostra o tempo marcado.
  const [rascunho, setRascunho] = useState<string | null>(null)
  const classe = `${estilos.celula} ${palavra.tempo !== null ? estilos.marcada : ''} ${proxima ? estilos.proxima : ''} ${problema ? estilos.invalida : ''}`

  function confirmar() {
    if (rascunho !== null) onEditar(indice, rascunho)
    setRascunho(null)
  }

  return (
    <div className={classe} data-proxima={proxima || undefined}>
      <button type="button" className={estilos.palavra} onClick={() => onIr(indice)}>
        {palavra.texto}
      </button>
      <input
        className={estilos.segundos}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="—"
        aria-label={`Segundos de ${palavra.texto}`}
        aria-invalid={problema ? true : undefined}
        aria-describedby={problema ? idMotivo : undefined}
        value={rascunho ?? mostrarTempo(palavra.tempo)}
        onChange={(e) => setRascunho(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            confirmar()
          } else if (e.key === 'Escape') setRascunho(null)
        }}
      />
      {problema && (
        <small id={idMotivo} className={estilos.motivo}>
          {problema === 'antes' ? 'antes da anterior' : 'passa do fim'}
        </small>
      )}
    </div>
  )
})

export default function ModoManual({ letra, onLetra, audio, temposIniciais, onMarcado, onMarcas, erro }: Props) {
  const idLetra = useId()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const gradeRef = useRef<HTMLDivElement | null>(null)
  const marcarRef = useRef<HTMLButtonElement | null>(null)

  // A marcação acompanha a letra: ao mudar o texto ela é refeita realinhando as marcas existentes.
  // Estado derivado durante o render (mesmo padrão do ModoModelo), sem efeito que corra atrás do estado.
  const [estado, setEstado] = useState(() => ({ letra, m: iniciarMarcacao(letra, temposIniciais) }))
  let m = estado.m
  if (estado.letra !== letra) {
    m = iniciarMarcacao(letra, comoOuvidas(estado.m))
    setEstado({ letra, m })
  }

  const [pulso, setPulso] = useState(0)
  // A duração que o player conhece: limita o que se digita nas caixas e acusa marcas que passam do fim.
  const [duracao, setDuracao] = useState<number | null>(null)
  const duracaoRef = useRef<number | null>(null)
  const mudouDuracao = useCallback((d: number | null) => {
    duracaoRef.current = d
    setDuracao(d)
  }, [])

  const versos = useMemo(() => versosMarcados(m), [m])
  const avisar = useRef(onMarcado)
  useEffect(() => {
    avisar.current = onMarcado
  })
  const semTempo = faltando(m)
  useEffect(() => {
    avisar.current(versos, semTempo)
  }, [versos, semTempo])
  const avisarMarcas = useRef(onMarcas)
  useEffect(() => {
    avisarMarcas.current = onMarcas
  })
  const marcas = useMemo(() => comoOuvidas(m), [m])
  useEffect(() => {
    avisarMarcas.current?.(marcas)
  }, [marcas])

  const problemas = useMemo(() => {
    const porPalavra = new Map<number, 'antes' | 'alem'>()
    for (const p of problemasDeTempo(
      m.palavras.map((palavra) => palavra.tempo),
      duracao,
    ))
      porPalavra.set(p.indice, p.tipo)
    return porPalavra
  }, [m.palavras, duracao])

  // Mantém a próxima palavra à vista rolando só a grade, sem arrastar a página.
  useEffect(() => {
    const grade = gradeRef.current
    const alvo = grade?.querySelector<HTMLElement>('[data-proxima]')
    if (!grade || !alvo) return
    const topo = alvo.offsetTop
    const base = topo + alvo.offsetHeight
    if (topo < grade.scrollTop) grade.scrollTop = topo
    else if (base > grade.scrollTop + grade.clientHeight) grade.scrollTop = base - grade.clientHeight
  }, [m.proxima])

  const alterar = useCallback((fn: (atual: Marcacao) => Marcacao) => setEstado((e) => ({ ...e, m: fn(e.m) })), [])
  const ir = useCallback((i: number) => alterar((atual) => irPara(atual, i)), [alterar])
  const editar = useCallback((i: number, texto: string) => alterar((atual) => editarTempo(atual, i, texto, duracaoRef.current)), [alterar])

  const proxima = m.palavras[m.proxima]
  const podeMarcar = audio !== null && proxima !== undefined

  function marcarAgora() {
    const audioEl = audioRef.current
    if (!audioEl || !proxima) return
    const tempo = audioEl.currentTime
    alterar((atual) => marcar(atual, tempo))
    setPulso((p) => p + 1)
  }

  /** Espaço marca com o foco no corpo da seção, na barra de posição e no botão de marcar; nos outros botões ele ativa o botão. */
  function espacoMarca(alvo: EventTarget, secao: HTMLElement): boolean {
    return alvo === secao || (alvo instanceof HTMLElement && alvo.closest('[data-espaco="marcar"]') !== null)
  }

  function aoTeclar(e: KeyboardEvent<HTMLElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey || ehCampoDeTexto(e.target)) return
    if (e.key === ' ' || e.code === 'Space') {
      if (!espacoMarca(e.target, e.currentTarget)) return
      e.preventDefault()
      if (!e.repeat) marcarAgora()
    } else if (e.key === 'Backspace') {
      e.preventDefault()
      if (!e.repeat) alterar(desfazer)
    }
  }

  // No botão de marcar o Espaço dispararia o clique ao soltar: já marcamos ao apertar, então o soltar não pode marcar de novo.
  function aoSoltar(e: KeyboardEvent<HTMLElement>) {
    if ((e.key === ' ' || e.code === 'Space') && !ehCampoDeTexto(e.target) && espacoMarca(e.target, e.currentTarget))
      e.preventDefault()
  }

  const total = m.palavras.length
  const marcadas = total - semTempo
  const classePulso = pulso === 0 ? '' : pulso % 2 ? estilos.bateuA : estilos.bateuB

  const versosGrade = useMemo(() => {
    const grupos: Array<Array<{ palavra: PalavraMarcada; indice: number }>> = []
    m.palavras.forEach((palavra, indice) => (grupos[palavra.verso] ??= []).push({ palavra, indice }))
    return grupos
  }, [m.palavras])

  return (
    <section className={estilos.modo} aria-label="Marcar à mão" tabIndex={-1} onKeyDown={aoTeclar} onKeyUp={aoSoltar}>
      <div className={estilos.coluna}>
        <label htmlFor={idLetra} className={estilos.rotulo}>
          Letra
        </label>
        <textarea
          id={idLetra}
          className={estilos.letra}
          value={letra}
          onChange={(e) => onLetra(e.target.value)}
          spellCheck={false}
        />
      </div>

      <Player
        src={audio}
        audioRef={audioRef}
        onComecou={() => marcarRef.current?.focus()}
        onDuracao={mudouDuracao}
      />
      {audio === null && <p className={estilos.nota}>Escolha o áudio acima para tocar a música e marcar.</p>}

      <button
        type="button"
        ref={marcarRef}
        data-espaco="marcar"
        className={`${estilos.marcar} ${classePulso}`}
        disabled={!podeMarcar}
        onClick={marcarAgora}
      >
        {proxima ? (
          <span>
            Marcar <b>&quot;{proxima.texto}&quot;</b> agora
          </span>
        ) : (
          <span>{total === 0 ? 'Digite a letra para marcar' : 'Tudo marcado'}</span>
        )}
        <kbd>Espaço</kbd>
      </button>

      <div className={estilos.contagem}>
        <span aria-live="polite">
          {marcadas} de {total} palavras marcadas
        </span>
        <span>
          Clique numa palavra para marcar de novo a partir dela · <kbd>⌫</kbd> desfaz
        </span>
      </div>

      {erro && (
        <p className={estilos.erro} role="alert">
          {erro}
        </p>
      )}

      {total > 0 && (
        <div className={estilos.grade} ref={gradeRef}>
          {versosGrade.map((verso, v) => (
            <div key={v} className={estilos.linha}>
              {verso.map(({ palavra, indice }) => (
                <Celula
                  key={indice}
                  indice={indice}
                  palavra={palavra}
                  proxima={indice === m.proxima}
                  problema={problemas.get(indice) ?? null}
                  onIr={ir}
                  onEditar={editar}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
