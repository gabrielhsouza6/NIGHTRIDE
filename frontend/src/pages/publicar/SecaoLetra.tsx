import { useEffect, useMemo, useRef, useState } from 'react'
import { analiseDisponivel } from '../../api/analises'
import { urlAudio } from '../../api/musicas'
import { alinharLetra, montarLrc, palavrasDoLrc, type PalavraOuvida, type VersoAlinhado } from './alinharLetra'
import ModoManual from './ModoManual'
import ModoModelo from './ModoModelo'
import estilos from './SecaoLetra.module.css'
import { casadasDe } from './prepararEnvio'
import { useAnalise, type OrigemAnalise } from './useAnalise'

export type Modo = 'modelo' | 'manual'

export type MudancaLetra = {
  letra: string
  /**
   * Os versos com o tempo de cada palavra; `null` quando não há o que enviar (a análise não terminou, falta marcar,
   * ou a música segue com os tempos já guardados). O LRC sai de `prepararEnvio`, na hora do envio, com a duração.
   */
  versos: VersoAlinhado[] | null
  /** Palavras sem tempo no modo à mão; 0 no modo do modelo. */
  faltando: number
  modo: Modo
}

type Props = {
  audio: File | null
  musicaId: number | null
  letraInicial: string
  sincronizadaInicial: string | null
  erro?: string
  onMudar(v: MudancaLetra): void
}

function contarPalavras(letra: string): number {
  return letra.split(/\s+/).filter(Boolean).length
}

function comoOuvidas(versos: VersoAlinhado[]): PalavraOuvida[] {
  return versos.flat().map((p) => ({ texto: p.texto, inicio: p.inicio, fim: p.inicio }))
}

/** Seção "Letra" do Publicar/Editar: a escolha entre o modelo e a marcação à mão, e o que cada um devolve. */
export default function SecaoLetra({ audio, musicaId, letraInicial, sincronizadaInicial, erro, onMudar }: Props) {
  // `null` até o servidor responder; falha ou resposta vazia contam como indisponível.
  const [disponivel, setDisponivel] = useState<boolean | null>(null)
  const [escolhido, setEscolhido] = useState<Modo>('modelo')
  const [letra, setLetra] = useState(letraInicial)
  const [versosMao, setVersosMao] = useState<VersoAlinhado[] | null>(null)
  const [faltandoMao, setFaltandoMao] = useState(0)
  // Os tempos guardados na música, lidos uma vez: base de realinhamento e ponto de partida da marcação à mão.
  const guardados = useMemo(() => (sincronizadaInicial ? palavrasDoLrc(sincronizadaInicial) : []), [sincronizadaInicial])
  // As marcas à mão de agora: guardadas a cada mudança, para trocar de modo (ou ajustar à mão) sem perder o trabalho.
  const [marcasMao, setMarcasMao] = useState<PalavraOuvida[] | null>(null)
  const [chaveManual, setChaveManual] = useState(0)
  // Na edição sem áudio novo a análise do áudio guardado só começa quando o usuário pede.
  const [analisarGuardado, setAnalisarGuardado] = useState(false)

  // Áudio novo: os tempos guardados e as marcas feitas para o áudio anterior não valem mais.
  const [audioVisto, setAudioVisto] = useState(audio)
  if (audioVisto !== audio) {
    setAudioVisto(audio)
    setMarcasMao(null)
    setVersosMao(null)
    setFaltandoMao(0)
    setChaveManual((n) => n + 1)
  }

  useEffect(() => {
    let ativo = true
    analiseDisponivel().then(
      (v) => ativo && setDisponivel(v === true),
      () => ativo && setDisponivel(false),
    )
    return () => {
      ativo = false
    }
  }, [])

  const modo: Modo = disponivel === false ? 'manual' : escolhido
  const origem: OrigemAnalise | null =
    disponivel !== true || modo !== 'modelo'
      ? null
      : audio
        ? { audio }
        : musicaId !== null && analisarGuardado
          ? { musicaId }
          : null
  const { estado, tentarDeNovo } = useAnalise(origem)

  // URL do player da marcação à mão: o arquivo escolhido (revogada ao trocar e ao sair) ou o áudio guardado.
  const [urlLocal, setUrlLocal] = useState<string | null>(null)
  useEffect(() => {
    if (!audio || modo !== 'manual') {
      setUrlLocal(null)
      return
    }
    const url = URL.createObjectURL(audio)
    setUrlLocal(url)
    return () => URL.revokeObjectURL(url)
  }, [audio, modo])
  const urlPlayer = audio ? urlLocal : musicaId !== null ? urlAudio(musicaId) : null

  // O alinhamento do modelo é refeito aqui, com a letra de agora (o do painel acompanha a letra adiada): o que se
  // envia sempre tem as mesmas palavras do texto enviado.
  const palavrasProntas = estado.fase === 'pronta' ? estado.palavras : null
  const versosModelo = useMemo(
    () => (palavrasProntas && letra.trim() !== '' ? alinharLetra(letra, palavrasProntas).versos : null),
    [palavrasProntas, letra],
  )

  // Os tempos guardados só valem para o áudio guardado: com áudio novo eles nunca entram.
  // Com a letra mudada e sem análise pronta, a música continua com eles, realinhados ao texto atual.
  const versosGuardados = useMemo(
    () => (!audio && guardados.length > 0 && letra.trim() !== '' ? alinharLetra(letra, guardados).versos : null),
    [audio, guardados, letra],
  )
  // Letra igual à guardada, áudio igual e nada novo: não há o que reenviar, o servidor mantém os tempos guardados.
  const semMudanca = !audio && guardados.length > 0 && letra === letraInicial

  let versos: VersoAlinhado[] | null
  let faltando = 0
  if (modo === 'manual') {
    versos = versosMao
    faltando = faltandoMao
    // Editar sem mexer na letra nem marcar nada não obriga a marcar: a música segue como estava.
    if (letraInicial !== '' && letra === letraInicial && faltando === contarPalavras(letra) && !versos) faltando = 0
    if (versos && semMudanca && versosGuardados && montarLrc(versos) === montarLrc(versosGuardados)) versos = null
  } else {
    versos = versosModelo ?? (semMudanca ? null : versosGuardados)
  }
  const casadas = versos ? casadasDe(versos) : 0
  const mantendoGuardados = modo === 'modelo' && semMudanca && !versosModelo

  const avisar = useRef(onMudar)
  useEffect(() => {
    avisar.current = onMudar
  })
  useEffect(() => {
    avisar.current({ letra, versos, faltando, modo })
  }, [letra, versos, faltando, modo])

  function trocar(novo: Modo) {
    if (novo === modo) return
    setVersosMao(null)
    setFaltandoMao(0)
    setEscolhido(novo)
  }

  function ajustarAMao(alinhados: VersoAlinhado[]) {
    setMarcasMao(comoOuvidas(alinhados))
    setChaveManual((n) => n + 1)
    trocar('manual')
  }

  const semTempo =
    modo === 'modelo' && disponivel === true && letra.trim() !== '' && !mantendoGuardados && (!versos || casadas === 0)

  return (
    <div className={estilos.secao} aria-busy={disponivel === null}>
      {disponivel !== null && (
        <div className={estilos.modos} role="group" aria-label="Como marcar o tempo">
          {disponivel && (
            <button
              type="button"
              className={estilos.modo}
              aria-pressed={modo === 'modelo'}
              aria-labelledby="letra-modelo-titulo"
              aria-describedby="letra-modelo-texto"
              onClick={() => trocar('modelo')}
            >
              <b id="letra-modelo-titulo">Reconhecer com o modelo</b>
              <span id="letra-modelo-texto">Ele ouve a música e encontra o tempo de cada palavra.</span>
            </button>
          )}
          <button
            type="button"
            className={estilos.modo}
            aria-pressed={modo === 'manual'}
            aria-labelledby="letra-mao-titulo"
            aria-describedby="letra-mao-texto"
            onClick={() => trocar('manual')}
          >
            <b id="letra-mao-titulo">Marcar à mão</b>
            <span id="letra-mao-texto">Você toca a música e marca cada palavra.</span>
          </button>
        </div>
      )}
      {disponivel === false && (
        <p className={estilos.nota}>O reconhecimento da letra não está ativo neste servidor.</p>
      )}

      {modo === 'modelo' && disponivel === true && !audio && musicaId !== null && !analisarGuardado && (
        <div className={estilos.guardado}>
          <p className={estilos.nota}>O modelo ouve a música já publicada e encontra o tempo de cada palavra.</p>
          <button type="button" className={estilos.analisar} onClick={() => setAnalisarGuardado(true)}>
            Analisar o áudio guardado
          </button>
        </div>
      )}

      {modo === 'modelo' ? (
        <ModoModelo
          analise={estado}
          letra={letra}
          onLetra={setLetra}
          onTentarDeNovo={tentarDeNovo}
          onAjustarAMao={ajustarAMao}
        />
      ) : (
        <ModoManual
          key={chaveManual}
          letra={letra}
          onLetra={setLetra}
          audio={urlPlayer}
          temposIniciais={marcasMao ?? (audio ? [] : guardados)}
          onMarcas={setMarcasMao}
          onMarcado={(v, falta) => {
            setVersosMao(v)
            setFaltandoMao(falta)
          }}
        />
      )}

      {semTempo && (
        <p className={estilos.aviso} role="status">
          {estado.fase === 'pronta' && versos
            ? 'A letra vai sem tempo: o modelo não reconheceu as palavras dela.'
            : 'A letra vai sem tempo: a análise não terminou.'}
        </p>
      )}
      {erro && (
        <p className={estilos.erro} role="alert" tabIndex={-1} data-invalido="true">
          {erro}
        </p>
      )}
    </div>
  )
}
