import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

type Valor = {
  sobrescritas: ReadonlyMap<number, boolean>
  definir(id: number, favorita: boolean): void
}

const FavoritosContext = createContext<Valor | null>(null)

/** Guarda o último estado de favorito escolhido por música, para cartões e player mostrarem o mesmo coração. */
export function FavoritosProvider({ children }: { children: ReactNode }) {
  const [sobrescritas, setSobrescritas] = useState<ReadonlyMap<number, boolean>>(new Map())

  const definir = useCallback((id: number, favorita: boolean) => {
    setSobrescritas((atual) => new Map(atual).set(id, favorita))
  }, [])

  useEffect(() => {
    const limpar = () => setSobrescritas(new Map())
    // Sair ou entrar com outra conta: as escolhas guardadas eram da conta anterior.
    window.addEventListener('sessao:saiu', limpar)
    window.addEventListener('sessao:entrou', limpar)
    return () => {
      window.removeEventListener('sessao:saiu', limpar)
      window.removeEventListener('sessao:entrou', limpar)
    }
  }, [])

  const valor = useMemo(() => ({ sobrescritas, definir }), [sobrescritas, definir])
  return <FavoritosContext.Provider value={valor}>{children}</FavoritosContext.Provider>
}

/**
 * Valor de favorito de uma música: a escolha mais recente do usuário, ou `inicial` (o que veio da API).
 * Sem provider (testes isolados) cada chamada guarda o próprio valor.
 */
export function useFavorita(id: number, inicial: boolean | null): [boolean | null, (v: boolean) => void] {
  const contexto = useContext(FavoritosContext)
  const [local, setLocal] = useState<boolean | null>(null)
  const definirNoContexto = contexto?.definir
  const definir = useCallback(
    (v: boolean) => {
      if (definirNoContexto) definirNoContexto(id, v)
      else setLocal(v)
    },
    [definirNoContexto, id],
  )
  const valor = contexto ? (contexto.sobrescritas.get(id) ?? inicial) : (local ?? inicial)
  return [valor, definir]
}
