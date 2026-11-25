/** "1 música", "3 músicas": a contagem que as playlists mostram embaixo do nome. */
export function totalMusicas(n: number): string {
  return `${n} ${n === 1 ? 'música' : 'músicas'}`
}
