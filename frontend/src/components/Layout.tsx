import { Outlet, useLocation } from 'react-router'
import BarraPlayer from './BarraPlayer'
import Navegacao from './Navegacao'
import estilos from './Layout.module.css'

const TELAS_DE_ENTRADA = ['/entrar', '/cadastrar']

export default function Layout() {
  const entrada = TELAS_DE_ENTRADA.includes(useLocation().pathname)

  return (
    <div className={entrada ? `${estilos.casca} ${estilos.semNavegacao}` : estilos.casca}>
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
  )
}
