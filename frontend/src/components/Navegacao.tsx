import { Heart, House, ListMusic, LogIn, LogOut, Search, Upload, type LucideIcon } from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import Placa from './Placa'
import estilos from './Navegacao.module.css'

const ITENS: { para: string; rotulo: string; Icone: LucideIcon }[] = [
  { para: '/', rotulo: 'Início', Icone: House },
  { para: '/buscar', rotulo: 'Buscar', Icone: Search },
  { para: '/favoritos', rotulo: 'Favoritas', Icone: Heart },
  { para: '/playlists', rotulo: 'Playlists', Icone: ListMusic },
  { para: '/publicar', rotulo: 'Publicar', Icone: Upload },
]

function classeDoItem({ isActive }: { isActive: boolean }) {
  return isActive ? `${estilos.item} ${estilos.ativo}` : estilos.item
}

export default function Navegacao() {
  const { usuario, sair } = useAuth()
  const navegar = useNavigate()
  const local = useLocation()

  function aoSair() {
    sair()
    navegar('/entrar')
  }

  return (
    <nav className={estilos.navegacao} aria-label="Principal">
      <Placa className={estilos.placa} />
      <ul className={estilos.lista}>
        {usuario ? (
          <>
            {ITENS.map(({ para, rotulo, Icone }) => (
              <li key={para}>
                <NavLink to={para} end={para === '/'} className={classeDoItem}>
                  <Icone aria-hidden="true" size={22} />
                  <span className={estilos.rotulo}>{rotulo}</span>
                </NavLink>
              </li>
            ))}
            <li className={estilos.sair}>
              <button type="button" className={estilos.item} onClick={aoSair}>
                <LogOut aria-hidden="true" size={22} />
                <span className={estilos.rotulo}>Sair</span>
              </button>
            </li>
          </>
        ) : (
          <li>
            <NavLink to={'/entrar?voltar=' + encodeURIComponent(local.pathname + local.search)} className={classeDoItem}>
              <LogIn aria-hidden="true" size={22} />
              <span className={estilos.rotulo}>Entrar</span>
            </NavLink>
          </li>
        )}
      </ul>
    </nav>
  )
}
