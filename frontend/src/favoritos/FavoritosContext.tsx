import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

type Valor = {
  sobrescritas: ReadonlyMap<number, boolean>
  definir(id: number, favorita: boolean): void
  /** Trava por música: true se conseguiu a vez de enviar, false se já há envio em andamento. */
  comecar(id: number): boolean
  terminar(id: number): void
}

/** Trava de envio por id de música, compartilhada por todos os corações da mesma música (cartão, player). */
export type Trava = { comecar(): boolean; terminar(): void }

const FavoritosContext = createContext<Valor | null>(null)

/** Guarda o último estado de favorito escolhido por música, para cartões e player mostrarem o mesmo coração. */
export function FavoritosProvider({ children }: { children: ReactNode }) {
  const [sobrescritas, setSobrescritas] = useState<ReadonlyMap<number, boolean>>(new Map())

  const enviando = useRef(new Set<number>())
  const comecar = useCallback((id: number) => {
    if (enviando.current.has(id)) return false
    enviando.current.add(id)
    return true
  }, [])
  const terminar = useCallback((id: number) => {
    enviando.current.delete(id)
  }, [])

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

  const valor = useMemo(() => ({ sobrescritas, definir, comecar, terminar }), [sobrescritas, definir, comecar, terminar])
  return <FavoritosContext.Provider value={valor}>{children}</FavoritosContext.Provider>
}

/**
 * Valor de favorito de uma música: a escolha mais recente do usuário, ou `inicial` (o que veio da API).
 * Sem provider (testes isolados) cada chamada guarda o próprio valor e a própria trava.
 */
export function useFavorita(id: number, inicial: boolean | null): [boolean | null, (v: boolean) => void, Trava] {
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
  const enviandoLocal = useRef(false)
  const comecarNoContexto = contexto?.comecar
  const terminarNoContexto = contexto?.terminar
  const trava = useMemo<Trava>(
    () => ({
      comecar() {
        if (comecarNoContexto) return comecarNoContexto(id)
        if (enviandoLocal.current) return false
        enviandoLocal.current = true
        return true
      },
      terminar() {
        if (terminarNoContexto) terminarNoContexto(id)
        else enviandoLocal.current = false
      },
    }),
    [comecarNoContexto, terminarNoContexto, id],
  )
  return [valor, definir, trava]
}
