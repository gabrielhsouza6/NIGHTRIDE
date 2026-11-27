import type { VersoAlinhado } from './alinharLetra'
import { montarLrc } from './alinharLetra'
import { problemasDeTempo } from './marcacao'

export type ResultadoEnvio =
  /** `lrc` é o que se manda (`null`: a letra vai sem tempo); `semReconhecer` é verdadeiro quando o modelo não casou nenhuma palavra. */
  | { ok: true; lrc: string | null; semReconhecer: boolean }
  /** Um tempo que o servidor recusaria; `indice` é a posição da palavra na letra (contando os versos em sequência). */
  | { ok: false; mensagem: string; indice: number }

/** "1:05.4": minutos, segundos e décimos de um tempo. */
export function tempoCurto(segundos: number): string {
  const decimos = Math.round(Math.max(0, segundos) * 10)
  const min = Math.floor(decimos / 600)
  return `${min}:${((decimos % 600) / 10).toFixed(1).padStart(4, '0')}`
}

/** Quantas palavras têm tempo que veio do modelo (e não de uma estimativa). */
export function casadasDe(versos: VersoAlinhado[]): number {
  return versos.reduce((n, v) => n + v.filter((p) => p.casou).length, 0)
}

/**
 * Última conferência antes do envio, para o servidor nunca recusar os tempos sem a pessoa saber por quê.
 * Do modelo: os tempos estimados ficam em [0, duração] e nunca andam para trás; sem nenhuma palavra casada a letra
 * vai sem tempo. À mão: marca antes da anterior ou além do fim da música não é corrigida em silêncio, vira erro.
 */
export function prepararEnvio(
  versos: VersoAlinhado[],
  duracao: number | null,
  origem: 'modelo' | 'manual',
): ResultadoEnvio {
  if (origem === 'manual') {
    const palavras = versos.flat()
    const [problema] = problemasDeTempo(
      palavras.map((p) => p.inicio),
      duracao,
    )
    if (problema) {
      const p = palavras[problema.indice]
      return {
        ok: false,
        indice: problema.indice,
        mensagem:
          problema.tipo === 'antes'
            ? `O tempo de "${p.texto}" (${tempoCurto(p.inicio)}) vem antes do da palavra anterior.`
            : `O tempo de "${p.texto}" passa do fim da música.`,
      }
    }
    return { ok: true, lrc: montarLrc(versos), semReconhecer: false }
  }

  if (casadasDe(versos) === 0) return { ok: true, lrc: null, semReconhecer: true }
  let anterior = 0
  const ajustados = versos.map((verso) =>
    verso.map((p) => {
      if (p.casou) {
        anterior = p.inicio
        return p
      }
      const limitado = Math.min(Math.max(0, p.inicio), duracao ?? Infinity)
      anterior = Math.max(anterior, limitado)
      return { ...p, inicio: anterior }
    }),
  )
  return { ok: true, lrc: montarLrc(ajustados), semReconhecer: false }
}
