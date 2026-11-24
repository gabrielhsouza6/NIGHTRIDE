import estilos from './EsqueletosBusca.module.css'

type Props = {
  /** Quantas linhas vazias desenhar. */
  quantidade?: number
  /** Lido pelo leitor de tela no lugar do desenho. */
  rotulo: string
}

/**
 * Resultados de música carregando, no formato das paradas do mapa da linha (ParadasMusicas): o traço da linha,
 * a placa quadrada de cada parada, título e artista, e o lugar dos botões. Nada pula quando a lista chega.
 */
export function EsqueletoParadas({ quantidade = 6, rotulo }: Props) {
  return (
    <div role="status" aria-live="polite">
      <span className={estilos.somenteLeitor}>{rotulo}</span>
      <ol className={estilos.linha} aria-hidden="true">
        {Array.from({ length: quantidade }, (_, i) => (
          <li key={i} className={estilos.parada}>
            <span className={estilos.placa} />
            <span className={estilos.textos}>
              <span className={estilos.titulo} style={{ width: `${62 - (i % 3) * 12}%` }} />
              <span className={estilos.meta} style={{ width: `${44 - (i % 2) * 10}%` }} />
            </span>
            <span className={estilos.botao} />
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Playlists públicas carregando, no formato das linhas de resultado (nome e "de @dono · N músicas"). */
export function EsqueletoPlaylists({ quantidade = 4, rotulo }: Props) {
  return (
    <div role="status" aria-live="polite">
      <span className={estilos.somenteLeitor}>{rotulo}</span>
      <ul className={estilos.playlists} aria-hidden="true">
        {Array.from({ length: quantidade }, (_, i) => (
          <li key={i} className={estilos.playlist}>
            <span className={estilos.titulo} style={{ width: `${40 - (i % 3) * 8}%` }} />
            <span className={estilos.meta} style={{ width: '28%' }} />
          </li>
        ))}
      </ul>
    </div>
  )
}
