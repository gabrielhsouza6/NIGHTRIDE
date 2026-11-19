import { useEffect } from 'react'
import { NOME_APP } from '../config'

/** Põe o título da tela e o nome do app no título da aba do navegador. */
export function useTituloPagina(titulo: string): void {
  useEffect(() => {
    document.title = titulo ? `${titulo} · ${NOME_APP}` : NOME_APP
  }, [titulo])
}
