const LIMITE_MS = 10_000

/**
 * Lê a duração do arquivo com um <audio> (o backend não decodifica áudio).
 * Rejeita se o navegador não entende o arquivo ou não responde em 10 s
 * (alguns navegadores móveis nunca disparam loadedmetadata nem error).
 */
export function lerDuracao(arquivo: File): Promise<number> {
  return new Promise((resolver, rejeitar) => {
    const url = URL.createObjectURL(arquivo)
    const audio = document.createElement('audio')
    let encerrado = false
    const encerrar = (acao: () => void) => {
      if (encerrado) return
      encerrado = true
      clearTimeout(relogio)
      audio.onloadedmetadata = null
      audio.onerror = null
      audio.removeAttribute('src')
      URL.revokeObjectURL(url)
      acao()
    }
    const relogio = setTimeout(() => encerrar(() => rejeitar(new Error('tempo esgotado'))), LIMITE_MS)
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      const d = audio.duration
      // Áudio curto demais arredonda para 0 e o backend o recusaria: pelo menos 1 s.
      const segundos = d > 0 ? Math.max(1, Math.round(d)) : NaN
      encerrar(() => (Number.isFinite(segundos) ? resolver(segundos) : rejeitar(new Error('duração ilegível'))))
    }
    audio.onerror = () => encerrar(() => rejeitar(new Error('áudio ilegível')))
    audio.src = url
  })
}
