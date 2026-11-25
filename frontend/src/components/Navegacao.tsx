import { ChartColumn, Heart, House, ListMusic, LogIn, LogOut, Search, Upload, type LucideIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { itemDaRota, marcarSentido, type Lugar } from '../cena/lugares'
import { usePlayer } from '../player/PlayerContext'
import { usePulso } from '../player/ritmo'
import Placa from './Placa'
import estilos from './Navegacao.module.css'

/** Os lugares do ônibus, da frente para o fundo. O nome do lugar é decoração; o link se chama pela ação. */
const ITENS: { para: string; rotulo: string; onde: string; lugar: Lugar; Icone: LucideIcon }[] = [
  { para: '/buscar', rotulo: 'Buscar', onde: 'Mapa da linha', lugar: 'mapa', Icone: Search },
  { para: '/', rotulo: 'Início', onde: 'Seu banco', lugar: 'banco', Icone: House },
  { para: '/favoritos', rotulo: 'Favoritas', onde: 'Mochila', lugar: 'bagageiro', Icone: Heart },
  { para: '/playlists', rotulo: 'Playlists', onde: 'Bagageiro', lugar: 'bagageiro', Icone: ListMusic },
  { para: '/publicar', rotulo: 'Publicar', onde: 'Fundão', lugar: 'fundao', Icone: Upload },
  { para: '/painel', rotulo: 'Painel', onde: 'Última fila', lugar: 'fundao', Icone: ChartColumn },
]

function classeDoItem({ isActive }: { isActive: boolean }) {
  return isActive ? `${estilos.item} ${estilos.ativo}` : estilos.item
}

/** Onde está o passageiro: o item da rota atual ou, numa tela sem item (página da música), o do mesmo lugar. */
function useVoce(lista: RefObject<HTMLUListElement | null>, lugar: Lugar, caminho: string) {
  const [posicao, setPosicao] = useState<{ x: number; y: number; para: string | null } | null>(null)

  useLayoutEffect(() => {
    const ul = lista.current
    if (!ul) return
    function medir() {
      if (!ul) return
      const item = itemDaRota(caminho)
      const alvo =
        ul.querySelector<HTMLElement>('[aria-current="page"]') ??
        (item ? ul.querySelector<HTMLElement>(`[data-para="${item}"]`) : null) ??
        ul.querySelector<HTMLElement>(`[data-lugar="${lugar}"]`)
      setPosicao(
        alvo
          ? { x: alvo.offsetLeft + alvo.offsetWidth / 2, y: alvo.offsetTop + alvo.offsetHeight / 2, para: alvo.getAttribute('data-para') }
          : null,
      )
    }
    medir()
    if (typeof ResizeObserver === 'undefined') return
    const observador = new ResizeObserver(medir)
    observador.observe(ul)
    return () => observador.disconnect()
  }, [lista, lugar, caminho])

  return posicao
}

/**
 * O corredor do ônibus. No desktop é a planta do ônibus vista de cima, com a placa na frente;
 * no celular, a barra de baixo. O ponto âmbar é você: ao trocar de tela ele anda até o novo lugar.
 */
export default function Navegacao({ lugar }: { lugar: Lugar }) {
  const { usuario, sair } = useAuth()
  const navegar = useNavigate()
  const local = useLocation()
  const { atual } = usePlayer()
  const lista = useRef<HTMLUListElement>(null)
  const voce = useRef<HTMLSpanElement>(null)
  const posicao = useVoce(lista, lugar, local.pathname)
  usePulso(voce)

  function aoSair() {
    sair()
    navegar('/entrar')
  }

  const estiloVoce = posicao ? ({ '--voce-x': `${posicao.x}px`, '--voce-y': `${posicao.y}px` } as CSSProperties) : undefined

  return (
    <nav className={estilos.navegacao} aria-label="Principal">
      <div className={estilos.onibus}>
        {/* A frente do ônibus: o letreiro de destino, que se reescreve a cada música. */}
        <Placa className={estilos.placa} chave={atual?.id} />
        <div className={estilos.corredor}>
        <span ref={voce} className={estilos.voce} style={estiloVoce} data-visivel={posicao !== null || undefined} data-alvo={posicao?.para ?? undefined} aria-hidden="true" />
        <ul ref={lista} className={estilos.lista}>
          {usuario ? (
            ITENS.map(({ para, rotulo, onde, lugar: destino, Icone }) => (
              <li key={para}>
                <NavLink
                  to={para}
                  end={para === '/'}
                  viewTransition
                  className={classeDoItem}
                  data-lugar={destino}
                  data-para={para}
                  onClick={() => marcarSentido(lugar, destino)}
                >
                  <Icone aria-hidden="true" size={22} />
                  <span className={estilos.textos}>
                    <span className={estilos.rotulo}>{rotulo}</span>
                    <span className={estilos.onde} aria-hidden="true">
                      {onde}
                    </span>
                  </span>
                </NavLink>
              </li>
            ))
          ) : (
            <li>
              <NavLink to={'/entrar?voltar=' + encodeURIComponent(local.pathname + local.search)} className={classeDoItem}>
                <LogIn aria-hidden="true" size={22} />
                <span className={estilos.textos}>
                  <span className={estilos.rotulo}>Entrar</span>
                </span>
              </NavLink>
            </li>
          )}
        </ul>
        </div>
      </div>
      {usuario && (
        <button type="button" className={`${estilos.item} ${estilos.sair}`} onClick={aoSair} aria-label="Sair" title="Sair">
          <LogOut aria-hidden="true" size={22} />
          <span className={estilos.textos}>
            <span className={estilos.rotulo}>Sair</span>
            <span className={estilos.onde} aria-hidden="true">
              Descer do ônibus
            </span>
          </span>
        </button>
      )}
    </nav>
  )
}
