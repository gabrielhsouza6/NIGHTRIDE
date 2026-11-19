import grade from './ListaMusicas.module.css'
import estilos from './EsqueletoMusicas.module.css'

type Props = {
  /** Quantos cartões vazios desenhar; o bastante para encher uma ou duas linhas da grade. */
  quantidade?: number
  /** Lido pelo leitor de tela no lugar dos cartões. */
  rotulo?: string
}

/** Cartões de música no formato final, sem conteúdo, enquanto a lista carrega. */
export default function EsqueletoMusicas({ quantidade = 6, rotulo = 'Carregando músicas…' }: Props) {
  return (
    <div role="status" aria-live="polite">
      <span className={estilos.somenteLeitor}>{rotulo}</span>
      <ul className={grade.grade} aria-hidden="true">
        {Array.from({ length: quantidade }, (_, i) => (
          <li key={i} className={estilos.cartao}>
            <span className={estilos.capa} />
            <span className={estilos.linhaTitulo} />
            <span className={estilos.linhaMeta} />
          </li>
        ))}
      </ul>
    </div>
  )
}
