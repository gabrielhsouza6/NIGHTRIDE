import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { buscarMusicas, historico } from '../../api/musicas'
import { minhasPlaylists } from '../../api/playlists'
import type { MusicaResumo, PlaylistResumo } from '../../api/tipos'
import Carregando from '../../components/Carregando'
import EsqueletoMusicas from '../../components/EsqueletoMusicas'
import EstadoVazio from '../../components/EstadoVazio'
import ListaMusicas from '../../components/ListaMusicas'
import { DE_INICIO } from '../../components/origemPlaylist'
import { useTituloPagina } from '../../components/tituloPagina'
import estilosPagina from '../../components/Pagina.module.css'
import estilos from './Inicio.module.css'

const LIMITE_HISTORICO = 10

type Estado<T> = { situacao: 'carregando' } | { situacao: 'erro' } | { situacao: 'ok'; dados: T }

/** Carrega uma seção por conta própria; resposta de uma tentativa antiga é descartada. */
function useSecao<T>(carregar: () => Promise<T>): [Estado<T>, () => void] {
  const [estado, setEstado] = useState<Estado<T>>({ situacao: 'carregando' })
  const [tentativa, setTentativa] = useState(0)
  const carregarRef = useRef(carregar)
  carregarRef.current = carregar

  useEffect(() => {
    let ativo = true
    carregarRef
      .current()
      .then((dados) => {
        if (ativo) setEstado({ situacao: 'ok', dados })
      })
      .catch(() => {
        if (ativo) setEstado({ situacao: 'erro' })
      })
    return () => {
      ativo = false
    }
  }, [tentativa])

  const repetir = useCallback(() => {
    setEstado({ situacao: 'carregando' })
    setTentativa((n) => n + 1)
  }, [])
  return [estado, repetir]
}

function vazia<T>(e: Estado<T[]>): boolean {
  return e.situacao === 'ok' && e.dados.length === 0
}

type PropsSecao<T> = {
  id: string
  titulo: string
  estado: Estado<T[]>
  aoRepetir: () => void
  vazio: ReactNode
  children: (dados: T[]) => ReactNode
  acao?: ReactNode
  /** O que mostrar enquanto carrega; listas de música usam cartões-esqueleto. */
  carregando?: ReactNode
}

function Secao<T>({ id, titulo, estado, aoRepetir, vazio, children, acao, carregando = <Carregando /> }: PropsSecao<T>) {
  return (
    <section aria-labelledby={id} className={estilos.secao}>
      <div className={estilos.cabecalho}>
        <h2 id={id} className={estilos.tituloSecao}>
          {titulo}
        </h2>
        {acao}
      </div>
      {estado.situacao === 'carregando' && carregando}
      {estado.situacao === 'erro' && (
        <div className={estilos.erro} role="alert">
          <p>Não foi possível carregar.</p>
          <button type="button" className={estilos.repetir} onClick={aoRepetir}>
            Tentar de novo
          </button>
        </div>
      )}
      {estado.situacao === 'ok' && (estado.dados.length === 0 ? vazio : children(estado.dados))}
    </section>
  )
}

export default function Inicio() {
  useTituloPagina('Início')

  const [recentes, repetirRecentes] = useSecao<MusicaResumo[]>(() =>
    historico(0).then((p) => p.conteudo.slice(0, LIMITE_HISTORICO)),
  )
  const [playlists, repetirPlaylists] = useSecao<PlaylistResumo[]>(minhasPlaylists)
  const [tocadas, repetirTocadas] = useSecao<MusicaResumo[]>(() =>
    buscarMusicas({ q: '' }).then((r) => r.itens),
  )

  const tudoVazio = vazia(recentes) && vazia(playlists) && vazia(tocadas)

  return (
    <main className={estilosPagina.pagina}>
      <h1 className={estilosPagina.titulo}>Início</h1>

      {tudoVazio ? (
        <section className={estilos.primeiro}>
          <EstadoVazio
            titulo="Comece buscando uma música"
            texto="Ouça algo e o histórico aparece aqui. Crie playlists para guardar o que você gosta."
            acao={
              <Link to="/buscar" className={estilos.primario}>
                Buscar músicas
              </Link>
            }
          />
        </section>
      ) : (
        <div className={estilos.secoes}>
          <Secao
            id="titulo-recentes"
            titulo="Ouvidas recentemente"
            estado={recentes}
            aoRepetir={repetirRecentes}
            carregando={<EsqueletoMusicas quantidade={4} />}
            vazio={
              <EstadoVazio
                texto="Você ainda não ouviu nenhuma música."
                acao={
                  <Link to="/buscar" className={estilos.link}>
                    Buscar músicas
                  </Link>
                }
              />
            }
          >
            {(itens) => <ListaMusicas musicas={itens} vazio={null} />}
          </Secao>

          <Secao
            id="titulo-playlists"
            titulo="Suas playlists"
            estado={playlists}
            aoRepetir={repetirPlaylists}
            acao={
              <Link to="/playlists?nova=1" className={estilos.link}>
                Criar playlist
              </Link>
            }
            vazio={<EstadoVazio texto="Você ainda não criou nenhuma playlist. Use Criar playlist, ao lado do título." />}
          >
            {(itens) => (
              <ul className={estilos.playlists}>
                {itens.map((p) => (
                  <li key={p.id}>
                    <Link to={`/playlist/${p.id}`} state={DE_INICIO} className={estilos.playlist}>
                      <span className={estilos.playlistNome}>{p.nome}</span>
                      <span className={estilos.playlistMeta}>
                        {p.publica ? 'Pública' : 'Privada'} · {p.totalMusicas} {p.totalMusicas === 1 ? 'música' : 'músicas'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Secao>

          <Secao
            id="titulo-tocadas"
            titulo="Mais tocadas"
            estado={tocadas}
            aoRepetir={repetirTocadas}
            carregando={<EsqueletoMusicas quantidade={4} />}
            vazio={
              <EstadoVazio
                texto="Ainda não há músicas publicadas aqui."
                acao={
                  <Link to="/publicar" className={estilos.link}>
                    Publicar música
                  </Link>
                }
              />
            }
          >
            {(itens) => <ListaMusicas musicas={itens} vazio={null} />}
          </Secao>
        </div>
      )}
    </main>
  )
}
