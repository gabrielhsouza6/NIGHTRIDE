import { beforeEach, describe, expect, it } from 'vitest'
import type { Palavra } from './lrc'
import { marcarPalavras } from './marcarPalavras'

const palavras: Palavra[] = [
  { tempo: 0, fim: 1, texto: 'um' },
  { tempo: 1, fim: 2, texto: 'dois' },
  { tempo: 2, fim: 3, texto: 'três' },
]

let verso: HTMLElement
let spans: HTMLElement[]

beforeEach(() => {
  verso = document.createElement('li')
  spans = palavras.map((p) => {
    const span = document.createElement('span')
    span.dataset.t = p.texto
    span.textContent = p.texto
    verso.appendChild(span)
    return span
  })
})

const estados = () => spans.map((s) => s.getAttribute('data-estado') ?? undefined)

describe('marcarPalavras', () => {
  it('marca a palavra cantada, as feitas e deixa as futuras sem estado', () => {
    marcarPalavras(verso, palavras, 1.5, false)
    expect(estados()).toEqual(['feita', 'agora', undefined])
    expect(spans[1].style.getPropertyValue('--q')).toBe('0.5')
    expect(spans[0].style.getPropertyValue('--q')).toBe('')
  })

  it('com movimento reduzido a palavra cantada já nasce preenchida', () => {
    marcarPalavras(verso, palavras, 1.2, true)
    expect(spans[1].style.getPropertyValue('--q')).toBe('1')
  })

  it('depois do fim do verso todas ficam feitas e sem --q', () => {
    marcarPalavras(verso, palavras, 5, false)
    expect(estados()).toEqual(['feita', 'feita', 'feita'])
    expect(spans[2].style.getPropertyValue('--q')).toBe('')
  })

  it('antes da primeira palavra nenhuma tem estado, e voltar no tempo limpa as marcas', () => {
    marcarPalavras(verso, palavras, 5, false)
    marcarPalavras(verso, palavras, -1, false)
    expect(estados()).toEqual([undefined, undefined, undefined])
  })

  it('só escreve quando o valor muda', () => {
    marcarPalavras(verso, palavras, 1.5, false)
    let escritas = 0
    new MutationObserver(() => escritas++).observe(verso, { attributes: true, subtree: true })
    marcarPalavras(verso, palavras, 1.5, false)
    return Promise.resolve().then(() => expect(escritas).toBe(0))
  })
})
