import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { assinarQuadro, movimentoReduzido, usePulso } from '../../player/ritmo'
import { versoNaPosicao, type Verso } from './lrc'
import { marcarPalavras } from './marcarPalavras'
import { criarRelogio } from './relogioLetra'
import estilos from './Tocando.module.css'

/**
 * Letra com tempos: o verso sendo cantado fica em âmbar (é o que está tocando) e a caixa rola sozinha para
 * mantê-lo à vista, um pouco acima do meio. Só a caixa rola, nunca a página.
 * Dentro do verso, a palavra cantada é marcada direto no DOM a cada quadro (sem render do React); o verso atual
 * só vira estado quando o índice muda. O player informa a posição umas 4 vezes por segundo, então o relógio
 * estima o que está entre uma atualização e outra.
 */
export default function LetraCantada({ versos, posicao, tocando }: { versos: Verso[]; posicao: number; tocando: boolean }) {
  const relogio = useRef(criarRelogio())
  const [atual, setAtual] = useState(() => versoNaPosicao(versos, posicao))
  const anterior = useRef(atual)
  const palco = useRef<HTMLDivElement>(null)
  const caixa = useRef<HTMLOListElement>(null)
  const feixe = useRef<HTMLDivElement>(null)

  usePulso(palco)

  /** Lê o relógio, atualiza o verso atual (se mudou) e marca as palavras dos versos que mudaram. */
  const atualizar = useCallback(() => {
    const lista = caixa.current
    if (!lista) return
    const posicaoAgora = relogio.current.agora(performance.now(), tocando)
    const indice = versoNaPosicao(versos, posicaoAgora)
    const reduzido = movimentoReduzido()
    const antes = anterior.current
    if (indice !== antes) {
      // Os versos entre o de antes e o de agora: os já passados ficam todos cantados, os que vêm depois, limpos.
      const de = Math.max(0, Math.min(antes, indice))
      const ate = Math.min(versos.length - 1, Math.max(antes, indice))
      for (let i = de; i <= ate; i++) {
        const el = lista.children[i] as HTMLElement | undefined
        if (el && i !== indice) marcarPalavras(el, versos[i].palavras, i < indice ? Infinity : -Infinity, reduzido)
      }
      anterior.current = indice
      setAtual(indice)
    }
    const verso = lista.children[indice] as HTMLElement | undefined
    if (verso) marcarPalavras(verso, versos[indice].palavras, posicaoAgora, reduzido)
  }, [versos, tocando])

  // A cada mudança de posição (ou de tocar/pausar) o relógio é acertado e a letra marcada.
  useEffect(() => {
    relogio.current.sincronizar(posicao, performance.now(), tocando)
    atualizar()
  }, [posicao, tocando, atualizar])

  // Tocando, a marca anda a cada quadro; pausado ou com movimento reduzido, só nas mudanças de posição.
  useEffect(() => {
    if (!tocando || movimentoReduzido()) return
    return assinarQuadro(atualizar)
  }, [tocando, atualizar])

  // O verso atual cresce por transform, que não empurra o de baixo: ao trocar de verso, reserva embaixo a altura que
  // a escala acrescenta ((escala - 1) x altura do conteúdo). A escala vem do `--s` do CSS; nos outros versos zera.
  useLayoutEffect(() => {
    const lista = caixa.current
    if (!lista) return
    for (const li of Array.from(lista.children) as HTMLElement[]) li.style.marginBottom = ''
    if (movimentoReduzido()) return
    const li = lista.children[atual] as HTMLElement | undefined
    const conteudo = li?.querySelector<HTMLElement>('[data-conteudo]')
    if (!li || !conteudo) return
    const escala = parseFloat(getComputedStyle(li).getPropertyValue('--s')) || 1
    if (escala > 1) li.style.marginBottom = `${(escala - 1) * conteudo.offsetHeight}px`
  }, [atual])

  useEffect(() => {
    const lista = caixa.current
    const verso = lista?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!lista || !verso || typeof lista.scrollTo !== 'function') return
    lista.scrollTo({
      top: verso.offsetTop - lista.clientHeight * 0.35,
      behavior: movimentoReduzido() ? 'auto' : 'smooth',
    })
  }, [atual])

  // Ao entrar num refrão, o feixe de luz passa de novo (tirar e repor o atributo reinicia a animação).
  const refrao = versos[atual]?.refrao === true
  const indiceAnterior = useRef<number | undefined>(undefined)
  useEffect(() => {
    const novo = refrao && indiceAnterior.current !== atual
    indiceAnterior.current = atual
    const el = feixe.current
    if (!novo || !el || movimentoReduzido()) return
    el.removeAttribute('data-passa')
    void el.offsetWidth
    el.setAttribute('data-passa', '')
  }, [refrao, atual])

  return (
    <div ref={palco} data-palco="" data-refrao={refrao ? 'true' : 'false'}>
      <div data-fundo="" aria-hidden="true" />
      <ol ref={caixa} className={estilos.versos}>
        {versos.map((v, i) => (
          <li
            key={`${v.tempo}-${i}`}
            className={i === atual ? `${estilos.verso} ${estilos.versoAtual}` : i < atual ? `${estilos.verso} ${estilos.versoPassado}` : estilos.verso}
            aria-current={i === atual && v.texto ? 'true' : undefined}
            data-refrao={v.refrao ? 'true' : undefined}
          >
            {v.palavras.length > 0 ? (
              <span data-conteudo="">
                {v.palavras.map((p, j) => {
                  const texto = j < v.palavras.length - 1 ? `${p.texto} ` : p.texto
                  return (
                    <span key={j} className={estilos.palavra} data-t={texto}>
                      {texto}
                    </span>
                  )
                })}
              </span>
            ) : (
              <span className={estilos.pausa} aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>
      <div ref={feixe} data-feixe="" aria-hidden="true" />
    </div>
  )
}
