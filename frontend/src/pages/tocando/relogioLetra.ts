// Relógio da letra: o player só informa a posição umas 4 vezes por segundo,
// então entre uma atualização e outra a posição é estimada pelo tempo decorrido.

// Quanto tempo se extrapola sem atualização nova (player travado não faz a letra correr).
const LIMITE_EXTRAPOLACAO_S = 0.5
// Atraso de até este tanto no `timeupdate` não faz a posição voltar.
const TOLERANCIA_RECUO_S = 0.25

export type RelogioLetra = {
  sincronizar(posicao: number, instanteMs: number, tocando: boolean): void
  agora(instanteMs: number, tocando: boolean): number // segundos na música
}

export function criarRelogio(): RelogioLetra {
  let base = 0
  let desde = 0
  let tocandoAntes = false

  function agora(instanteMs: number, tocando: boolean): number {
    if (!tocando) return base
    return base + Math.min(LIMITE_EXTRAPOLACAO_S, (instanteMs - desde) / 1000)
  }

  function sincronizar(posicao: number, instanteMs: number, tocando: boolean): void {
    // Ao sair de `tocando` o relógio congela onde estava (o extrapolado), em vez de recuar à última posição, que pode
    // ter até 0,25 s de atraso; posição bem atrás disso é salto com a música parada e vale.
    const extrapolado = agora(instanteMs, tocando || tocandoAntes)
    const congela = !tocando && tocandoAntes && posicao <= extrapolado && extrapolado - posicao <= TOLERANCIA_RECUO_S
    // Só vale manter o extrapolado se a sincronização anterior também foi tocando: depois de uma parada, `desde` é o
    // instante da parada e o extrapolado ficaria adiantado.
    const atrasoPequeno = tocando && tocandoAntes && posicao < extrapolado && extrapolado - posicao <= TOLERANCIA_RECUO_S
    base = atrasoPequeno || congela ? extrapolado : posicao
    desde = instanteMs
    tocandoAntes = tocando
  }

  return { sincronizar, agora }
}
