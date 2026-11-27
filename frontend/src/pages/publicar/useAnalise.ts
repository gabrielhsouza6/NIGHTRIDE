import { useCallback, useEffect, useRef, useState } from 'react'
import { cancelarAnalise, consultarAnalise, criarAnalise } from '../../api/analises'
import { ErroApi } from '../../api/cliente'
import type { PalavraOuvida } from './alinharLetra'

export type OrigemAnalise = { audio: File } | { musicaId: number }

export type EstadoUi =
  | { fase: 'sem-audio' }
  | { fase: 'enviando'; bytes: number }
  | { fase: 'na-fila'; posicao: number }
  | { fase: 'ouvindo'; progresso: number; segundos: number; duracao: number; palavras: PalavraOuvida[] }
  | { fase: 'pronta'; palavras: PalavraOuvida[]; segundosGastos: number }
  | { fase: 'erro'; mensagem: string }

const INTERVALO_MS = 1000
/** Falhas seguidas de consulta (rede ou 5xx) toleradas antes de a análise virar erro. */
const FALHAS_TOLERADAS = 3
const ERRO_PADRAO = 'Não foi possível analisar o áudio.'

function mensagemDe(e: unknown): string {
  return e instanceof Error && e.message ? e.message : ERRO_PADRAO
}

/**
 * Cria a análise ao receber uma origem, consulta a cada ~1 s até PRONTA ou ERRO e cancela (DELETE) ao trocar de
 * origem ou desmontar. Respostas de uma análise anterior são ignoradas. Falhas de rede ou 5xx na consulta são toleradas
 * (até 3 seguidas); 404 e outros erros do cliente viram erro na hora. A última análise PRONTA fica guardada: voltar à
 * mesma origem (o mesmo arquivo ou a mesma música) reusa as palavras em vez de criar outra análise.
 */
export function useAnalise(origem: OrigemAnalise | null): { estado: EstadoUi; tentarDeNovo(): void } {
  const [estado, setEstado] = useState<EstadoUi>({ fase: 'sem-audio' })
  const [tentativa, setTentativa] = useState(0)
  const ultimaPronta = useRef<{ chave: File | number; estado: Extract<EstadoUi, { fase: 'pronta' }> } | null>(null)
  // A origem costuma ser um objeto novo a cada render: o efeito depende só do que a identifica.
  const audio = origem && 'audio' in origem ? origem.audio : null
  const musicaId = origem && 'musicaId' in origem ? origem.musicaId : null

  useEffect(() => {
    if (audio === null && musicaId === null) {
      setEstado({ fase: 'sem-audio' })
      return
    }
    const chave = audio ?? (musicaId as number)
    if (ultimaPronta.current?.chave === chave) {
      setEstado(ultimaPronta.current.estado)
      return
    }
    let ativo = true
    let id: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const comecou = Date.now()
    let falhas = 0
    setEstado({ fase: 'enviando', bytes: audio ? audio.size : 0 })

    async function consultar(analise: string) {
      try {
        const r = await consultarAnalise(analise)
        if (!ativo) return
        if (r.estado === 'ERRO') {
          setEstado({ fase: 'erro', mensagem: r.mensagemErro ?? ERRO_PADRAO })
        } else if (r.estado === 'PRONTA') {
          const pronta = { fase: 'pronta', palavras: r.palavras, segundosGastos: (Date.now() - comecou) / 1000 } as const
          ultimaPronta.current = { chave, estado: pronta }
          setEstado(pronta)
        } else {
          falhas = 0
          setEstado(
            r.estado === 'NA_FILA'
              ? { fase: 'na-fila', posicao: r.posicaoNaFila }
              : {
                  fase: 'ouvindo',
                  progresso: r.progresso,
                  segundos: r.segundosOuvidos,
                  duracao: r.duracao,
                  palavras: r.palavras,
                },
          )
          timer = setTimeout(() => void consultar(analise), INTERVALO_MS)
        }
      } catch (e) {
        if (!ativo) return
        // Rede e 5xx costumam passar sozinhos; qualquer erro do cliente (404 inclusive) não passa.
        const passageira = !(e instanceof ErroApi) || e.status >= 500
        if (passageira && falhas < FALHAS_TOLERADAS) {
          falhas++
          timer = setTimeout(() => void consultar(analise), INTERVALO_MS)
        } else setEstado({ fase: 'erro', mensagem: mensagemDe(e) })
      }
    }

    const alvo: OrigemAnalise = audio ? { audio } : { musicaId: musicaId as number }
    criarAnalise(alvo).then(
      (novo) => {
        if (!ativo) {
          void cancelarAnalise(novo).catch(() => {})
          return
        }
        id = novo
        void consultar(novo)
      },
      (e) => {
        if (ativo) setEstado({ fase: 'erro', mensagem: mensagemDe(e) })
      },
    )

    return () => {
      ativo = false
      clearTimeout(timer)
      if (id !== null) void cancelarAnalise(id).catch(() => {})
    }
  }, [audio, musicaId, tentativa])

  const tentarDeNovo = useCallback(() => setTentativa((n) => n + 1), [])
  return { estado, tentarDeNovo }
}
