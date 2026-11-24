import { Outlet, useLocation } from 'react-router'
import Janela from '../cena/Janela'
import { lugarDaRota } from '../cena/lugares'
import BarraPlayer from './BarraPlayer'
import Navegacao from './Navegacao'
import estilos from './Layout.module.css'

/**
 * A casca do app é o ônibus: o lugar onde o passageiro está (lugarDaRota) decide onde fica a janela
 * e onde fica a tela. Navegação (o corredor) some no ponto e na janela de "tocando agora".
 */
export default function Layout() {
  const lugar = lugarDaRota(useLocation().pathname)
  const semNavegacao = lugar === 'ponto' || lugar === 'janela'

  return (
    <div className={semNavegacao ? `${estilos.casca} ${estilos.semNavegacao}` : estilos.casca} data-lugar={lugar}>
      {!semNavegacao && <Navegacao lugar={lugar} />}
      <div className={estilos.lugar}>
        <Janela lugar={lugar} />
        <div className={estilos.conteudo}>
          <Outlet />
        </div>
      </div>
      {/* A faixa do player é fixa; o padding do conteúdo reserva a altura dela (--reserva-player).
          No ponto não há player; no tocando agora os controles ficam na janela. O <audio> vive no PlayerProvider. */}
      {lugar !== 'ponto' && lugar !== 'janela' && (
        <div className={estilos.slotPlayer}>
          <BarraPlayer />
        </div>
      )}
    </div>
  )
}
