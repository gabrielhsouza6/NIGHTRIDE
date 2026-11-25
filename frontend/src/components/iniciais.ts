/** Até duas letras do começo do título, para a capa que falta. */
export function iniciais(titulo: string): string {
  const letras = titulo
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
  return letras.toUpperCase() || '?'
}
