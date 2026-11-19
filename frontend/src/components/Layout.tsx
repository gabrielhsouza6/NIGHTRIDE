import { useCallback, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import Letreiro from './Letreiro'
import { LetreiroContext, type ConteudoLetreiro } from './letreiroContexto'
import BarraPlayer from './BarraPlayer'
import Navegacao from './Navegacao'
import estilos from './Layout.module.css'

const TELAS_DE_ENTRADA = ['/entrar', '/cadastrar']

export default function Layout() {
  const [letreiro, setLetreiro] = useState<ConteudoLetreiro>({ linha: '', destino: '' })
  const definir = useCallback((linha: string, destino: string) => {
    setLetreiro((atual) => (atual.linha === linha && atual.destino === destino ? atual : { linha, destino }))
  }, [])
  const valor = useMemo(() => ({ definir }), [definir])
  const entrada = TELAS_DE_ENTRADA.includes(useLocation().pathname)

  return (
    <LetreiroContext.Provider value={valor}>
      <div className={entrada ? `${estilos.casca} ${estilos.semNavegacao}` : estilos.casca}>
        <div className={estilos.topo}>
          <Letreiro linha={letreiro.linha} destino={letreiro.destino} />
        </div>
        {!entrada && <Navegacao />}
        <div className={estilos.conteudo}>
          <Outlet />
        </div>
        {/* A barra é fixa; o padding do conteúdo reserva a altura dela (--reserva-player).
            Telas de entrada não têm player. O <audio> vive no PlayerProvider, acima das rotas. */}
        {!entrada && (
          <div className={estilos.slotPlayer}>
            <BarraPlayer />
          </div>
        )}
      </div>
    </LetreiroContext.Provider>
  )
}
