import type { ReactNode } from 'react'
import estilos from './Estados.module.css'

type Props = {
  /** Omitido quando o vazio fica dentro de uma seção que já tem título. */
  titulo?: string
  texto: string
  /** Botão ou link que resolve o vazio: buscar, publicar, limpar filtro. */
  acao?: ReactNode
}

/** Vazio como uma linha de ônibus ainda sem paradas: o traço segue, a próxima parada é a ação. */
export default function EstadoVazio({ titulo, texto, acao }: Props) {
  return (
    <div className={estilos.vazio}>
      <span className={estilos.rota} aria-hidden="true" />
      <div className={estilos.corpo}>
        {titulo && <h2 className={estilos.titulo}>{titulo}</h2>}
        <p className={estilos.texto}>{texto}</p>
        {acao && <div className={estilos.acao}>{acao}</div>}
      </div>
    </div>
  )
}
