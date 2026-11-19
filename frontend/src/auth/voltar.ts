/** Destino depois de entrar: só caminhos internos (evita redirecionar para outro site). */
export function destinoDepoisDeEntrar(voltar: string | null): string {
  if (voltar && voltar.startsWith('/') && !voltar.startsWith('//') && !voltar.startsWith('/\\')) return voltar
  return '/'
}
