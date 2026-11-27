import { palavraNaPosicao, type Palavra } from './lrc'

/**
 * Marca, em cada palavra do verso, se ela está sendo cantada (`data-estado="agora"`, com `--q` de 0 a 1 do quanto já
 * foi cantada), se já foi (`"feita"`) ou se ainda vai ser (sem estado). Só escreve no DOM quando o valor muda.
 * Com movimento reduzido a palavra cantada já nasce preenchida (`--q` 1): nada anima.
 */
export function marcarPalavras(verso: HTMLElement, palavras: Palavra[], posicao: number, reduzido: boolean): void {
  const spans = verso.querySelectorAll<HTMLElement>('[data-t]')
  const { indice, progresso } = palavraNaPosicao({ tempo: 0, texto: '', palavras, refrao: false }, posicao)
  spans.forEach((span, i) => {
    const cantando = i === indice && progresso < 1
    const estado = i < indice || (i === indice && !cantando) ? 'feita' : cantando ? 'agora' : null
    if (span.getAttribute('data-estado') !== estado) {
      if (estado) span.setAttribute('data-estado', estado)
      else span.removeAttribute('data-estado')
    }
    const q = cantando ? String(reduzido ? 1 : Math.round(progresso * 1000) / 1000) : ''
    if (span.style.getPropertyValue('--q') !== q) {
      if (q) span.style.setProperty('--q', q)
      else span.style.removeProperty('--q')
    }
  })
}
