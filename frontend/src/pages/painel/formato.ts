/** "2026-11-05" vira "05/11"; o texto é cortado, sem passar por Date, para o fuso não mudar o dia. */
export function diaMes(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}
