import { createContext, useContext, useEffect } from 'react'
import { NOME_APP } from '../config'

export type ConteudoLetreiro = { linha: string; destino: string }

type Valor = { definir(linha: string, destino: string): void }

/** Fornecido pelo Layout. Fora dele (testes de página isolada) o hook não faz nada. */
export const LetreiroContext = createContext<Valor | null>(null)

/** Cada tela diz ao letreiro o número da linha (contexto curto) e o destino (título). */
export function useLetreiro(linha: string, destino: string): void {
  const definir = useContext(LetreiroContext)?.definir
  useEffect(() => {
    definir?.(linha, destino)
  }, [definir, linha, destino])
  useEffect(() => {
    document.title = destino ? `${destino} · ${NOME_APP}` : NOME_APP
  }, [destino])
}
