import { useId, type InputHTMLAttributes } from 'react'
import estilos from './Campo.module.css'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  rotulo: string
  /** Sem rótulo visível (o título da tela já diz o que é); o nome acessível continua sendo `rotulo`. */
  ocultarRotulo?: boolean
  erro?: string
  dica?: string
}

export default function Campo({ rotulo, ocultarRotulo, erro, dica, className, ...entrada }: Props) {
  const id = useId()
  const idErro = `${id}-erro`
  const idDica = `${id}-dica`
  const descricao = [erro ? idErro : null, dica ? idDica : null].filter(Boolean).join(' ') || undefined

  return (
    <div className={estilos.campo}>
      {!ocultarRotulo && (
        <label htmlFor={id} className={estilos.rotulo}>
          {rotulo}
        </label>
      )}
      <input
        {...entrada}
        id={id}
        aria-label={ocultarRotulo ? rotulo : undefined}
        className={`${estilos.entrada} ${erro ? estilos.comErro : ''} ${className ?? ''}`}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao}
      />
      {dica && (
        <p id={idDica} className={estilos.dica}>
          {dica}
        </p>
      )}
      {erro && (
        <p id={idErro} className={estilos.erro}>
          {erro}
        </p>
      )}
    </div>
  )
}
