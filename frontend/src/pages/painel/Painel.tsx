import { ArrowDown, ArrowUp, Pencil, Trash2, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { definirNoPainel, INICIO_MINUTOS, obterPainel } from '../../api/painel'
import type { PainelMusica, PainelResponse } from '../../api/tipos'
import Carregando from '../../components/Carregando'
import EstadoVazio from '../../components/EstadoVazio'
import estilosPagina from '../../components/Pagina.module.css'
import { useTituloPagina } from '../../components/tituloPagina'
import DialogoApagarMusica from './DialogoApagarMusica'
import { diaMes } from './formato'
import GraficoReproducoes from './GraficoReproducoes'
import estilos from './Painel.module.css'

type Situacao = 'carregando' | 'ok' | 'erro'
type Chave = 'titulo' | 'reproducoes' | 'minutosOuvidos' | 'favoritos' | 'emPlaylists'
type Ordem = { chave: Chave; direcao: 'ascending' | 'descending' }

const COLUNAS: { chave: Chave; rotulo: string }[] = [
  { chave: 'titulo', rotulo: 'Música' },
  { chave: 'reproducoes', rotulo: 'Reproduções' },
  { chave: 'minutosOuvidos', rotulo: 'Minutos ouvidos' },
  { chave: 'favoritos', rotulo: 'Favoritos' },
  { chave: 'emPlaylists', rotulo: 'Em playlists' },
]

const numero = (n: number) => Math.round(n).toLocaleString('pt-BR')

/** Só a data ("2026-11-01") vira "01/11/2026" como está; um instante ("2026-11-26T01:30:00Z") vale no dia de Brasília. */
function dataCompleta(iso: string): string {
  if (iso.length === 10) return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
  return data.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

function ordenar(musicas: PainelMusica[], ordem: Ordem | null): PainelMusica[] {
  if (!ordem) return musicas
  const sinal = ordem.direcao === 'ascending' ? 1 : -1
  return [...musicas].sort((a, b) =>
    ordem.chave === 'titulo' ? sinal * a.titulo.localeCompare(b.titulo, 'pt-BR') : sinal * (a[ordem.chave] - b[ordem.chave]),
  )
}

function semChave(mapa: Record<number, boolean>, id: number): Record<number, boolean> {
  const copia = { ...mapa }
  delete copia[id]
  return copia
}

export default function Painel() {
  useTituloPagina('Painel do artista')
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [painel, setPainel] = useState<PainelResponse | null>(null)
  const [mensagem, setMensagem] = useState('')
  const [aviso, setAviso] = useState('')
  /** Música com a confirmação de apagar aberta. */
  const [alvo, setAlvo] = useState<PainelMusica | null>(null)
  const [anuncio, setAnuncio] = useState('')
  /** Para onde o foco vai depois de apagar (a linha some, e o botão com ela). */
  const focoPendente = useRef<'musicas' | 'titulo' | null>(null)
  const tituloRef = useRef<HTMLHeadingElement>(null)
  const musicasRef = useRef<HTMLHeadingElement>(null)
  const [ordem, setOrdem] = useState<Ordem | null>(null)
  /** O que o passageiro marcou e ainda não voltou do servidor: o checkbox responde na hora. */
  const [marcadas, setMarcadas] = useState<Record<number, boolean>>({})
  /** Músicas com o salvamento em andamento: a caixa fica travada (aria-disabled, para o foco não sair dela). */
  const [salvando, setSalvando] = useState<Record<number, boolean>>({})
  const trava = useRef(new Set<number>())
  /** Só a recarga mais recente vale; uma resposta atrasada não sobrescreve a nova. */
  const recarga = useRef(0)
  const ativo = useRef(true)

  useEffect(() => {
    ativo.current = true
    const minha = ++recarga.current
    obterPainel()
      .then((r) => {
        if (!ativo.current || minha !== recarga.current) return
        setPainel(r)
        setSituacao('ok')
      })
      .catch((e: unknown) => {
        if (!ativo.current || minha !== recarga.current) return
        setMensagem(e instanceof ErroApi && e.message ? e.message : 'Não foi possível carregar o painel. Tente de novo.')
        setSituacao('erro')
      })
    return () => {
      ativo.current = false
    }
  }, [])

  const alternar = useCallback(async (musica: PainelMusica, valor: boolean) => {
    if (trava.current.has(musica.id)) return
    trava.current.add(musica.id)
    setSalvando((s) => ({ ...s, [musica.id]: true }))
    setAviso('')
    setMarcadas((m) => ({ ...m, [musica.id]: valor }))
    try {
      await definirNoPainel(musica.id, valor)
      const minha = ++recarga.current
      try {
        const atualizado = await obterPainel()
        if (ativo.current && minha === recarga.current) setPainel(atualizado)
      } catch {
        if (ativo.current) setAviso('A música foi atualizada, mas não deu para recarregar os números. Recarregue a página.')
      }
    } catch {
      if (ativo.current) setAviso('Não foi possível atualizar a música. Tente de novo.')
    } finally {
      trava.current.delete(musica.id)
      if (ativo.current) {
        setMarcadas((m) => semChave(m, musica.id))
        setSalvando((s) => semChave(s, musica.id))
      }
    }
  }, [])

  // Depois do render que tirou a linha: o título de destino já existe.
  useEffect(() => {
    const destino = focoPendente.current
    if (!destino) return
    focoPendente.current = null
    ;(destino === 'musicas' ? musicasRef : tituloRef).current?.focus()
  })

  function fecharConfirmacao() {
    const id = alvo?.id
    setAlvo(null)
    if (id !== undefined) document.getElementById(`apagar-${id}`)?.focus()
  }

  function aoApagar(apagada: PainelMusica) {
    setAlvo(null)
    setAviso('')
    setAnuncio(`“${apagada.titulo}” foi apagada.`)
    const restantes = musicas.filter((m) => m.id !== apagada.id)
    setPainel((p) => (p ? { ...p, musicas: p.musicas.filter((m) => m.id !== apagada.id) } : p))
    focoPendente.current = restantes.length > 0 ? 'musicas' : 'titulo'
    const minha = ++recarga.current
    obterPainel()
      .then((r) => {
        if (ativo.current && minha === recarga.current) setPainel(r)
      })
      .catch(() => {
        if (ativo.current) setAviso('A música foi apagada, mas não deu para recarregar os números. Recarregue a página.')
      })
  }

  function ordenarPor(chave: Chave) {
    setOrdem((atual) => {
      if (atual?.chave === chave) return { chave, direcao: atual.direcao === 'descending' ? 'ascending' : 'descending' }
      return { chave, direcao: chave === 'titulo' ? 'ascending' : 'descending' }
    })
  }

  const musicas = painel?.musicas ?? []
  const algumaContando = musicas.some((m) => marcadas[m.id] ?? m.noPainel)

  return (
    <main className={`${estilosPagina.pagina} ${estilos.pagina}`}>
      <div className={estilos.cabecalho}>
        <h1 ref={tituloRef} tabIndex={-1} className={estilosPagina.titulo}>
          Painel
        </h1>
        {situacao === 'ok' && painel && musicas.length > 0 && (
          <Link to="/publicar" className={estilos.primario}>
            <Upload size={20} aria-hidden="true" />
            Publicar música
          </Link>
        )}
      </div>

      {situacao === 'carregando' && <Carregando />}
      {situacao === 'ok' && (
        <p className={estilos.anuncio} role="status">
          {anuncio}
        </p>
      )}
      {situacao === 'erro' && (
        <p className={estilos.erro} role="alert">
          {mensagem}
        </p>
      )}

      {situacao === 'ok' && painel && musicas.length === 0 && (
        <div className={estilos.vazio}>
          <EstadoVazio
            texto="Você ainda não publicou músicas."
            acao={
              <Link to="/publicar" className={estilos.primario}>
                Publicar música
              </Link>
            }
          />
        </div>
      )}

      {situacao === 'ok' && painel && musicas.length > 0 && (
        <>
          <ul className={estilos.totais} role="list" aria-label="Totais">
            <li>
              <span className={estilos.rotulo}>Reproduções</span>
              <span className={estilos.numero}>{numero(painel.totalReproducoes)}</span>
            </li>
            <li>
              <span className={estilos.rotulo}>Minutos ouvidos</span>
              <span className={estilos.numero}>{numero(painel.minutosOuvidos)}</span>
            </li>
            <li>
              <span className={estilos.rotulo}>Favoritos</span>
              <span className={estilos.numero}>{numero(painel.totalFavoritos)}</span>
            </li>
            <li>
              <span className={estilos.rotulo}>Em playlists</span>
              <span className={estilos.numero}>{numero(painel.totalEmPlaylists)}</span>
            </li>
          </ul>
          <p className={estilos.nota}>Minutos contados desde {INICIO_MINUTOS}</p>

          <section className={estilos.secao} aria-labelledby="titulo-grafico">
            <h2 id="titulo-grafico" className={estilosPagina.tituloSecao}>
              Reproduções por dia
            </h2>
            <GraficoReproducoes dias={painel.reproducoesPorDia} />
            <details className={estilos.dias}>
              <summary>Ver os números por dia</summary>
              <table className={estilos.tabelaDias}>
                <caption className={estilos.somenteLeitor}>Reproduções por dia, nos últimos 30 dias</caption>
                <thead>
                  <tr>
                    <th scope="col">Dia</th>
                    <th scope="col">Reproduções</th>
                  </tr>
                </thead>
                <tbody>
                  {painel.reproducoesPorDia.map((d) => (
                    <tr key={d.data}>
                      <th scope="row">{diaMes(d.data)}</th>
                      <td>{numero(d.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>

          <section className={`${estilos.secao} ${estilos.secaoMusicas}`} aria-labelledby="titulo-musicas">
            <h2 id="titulo-musicas" ref={musicasRef} tabIndex={-1} className={estilosPagina.tituloSecao}>
              Suas músicas
            </h2>
            {!algumaContando && <p className={estilos.aviso}>Nenhuma música está contando no painel.</p>}
            {aviso && (
              <p className={estilos.erro} role="alert">
                {aviso}
              </p>
            )}
            <table className={estilos.tabela} role="table">
              <caption className={estilos.somenteLeitor}>Suas músicas publicadas e os números de cada uma</caption>
              <thead role="rowgroup">
                <tr role="row">
                  {COLUNAS.map(({ chave, rotulo }) => {
                    const direcao = ordem?.chave === chave ? ordem.direcao : null
                    return (
                      <th key={chave} scope="col" role="columnheader" className={chave === 'titulo' ? estilos.colunaTitulo : undefined} aria-sort={direcao ?? 'none'}>
                        <button type="button" className={estilos.ordenar} onClick={() => ordenarPor(chave)}>
                          {rotulo}
                          <span className={estilos.iconeOrdem} aria-hidden="true">
                            {direcao === 'descending' && <ArrowDown size={16} aria-hidden="true" />}
                            {direcao === 'ascending' && <ArrowUp size={16} aria-hidden="true" />}
                          </span>
                        </button>
                      </th>
                    )
                  })}
                  <th scope="col" role="columnheader" className={estilos.colunaContar}>
                    Contar no painel
                  </th>
                  <th scope="col" role="columnheader" className={estilos.colunaAcoes}>
                    <span className={estilos.somenteLeitor}>Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {ordenar(musicas, ordem).map((m) => {
                  const contando = marcadas[m.id] ?? m.noPainel
                  return (
                    <tr key={m.id} role="row" className={contando ? undefined : estilos.fora}>
                      <th scope="row" role="rowheader" className={estilos.celulaTitulo}>
                        <Link to={`/musica/${m.id}`} id={`musica-${m.id}`} className={estilos.musica}>
                          {m.titulo}
                        </Link>
                        <span className={estilos.publicada}>Publicada em {dataCompleta(m.publicadaEm)}</span>
                      </th>
                      <td role="cell" data-rotulo="Reproduções">{numero(m.reproducoes)}</td>
                      <td role="cell" data-rotulo="Minutos ouvidos">{numero(m.minutosOuvidos)}</td>
                      <td role="cell" data-rotulo="Favoritos">{numero(m.favoritos)}</td>
                      <td role="cell" data-rotulo="Em playlists">{numero(m.emPlaylists)}</td>
                      <td role="cell" className={estilos.celulaContar}>
                        <label className={estilos.contar}>
                          <input
                            type="checkbox"
                            checked={contando}
                            aria-describedby={`musica-${m.id}`}
                            aria-disabled={salvando[m.id] || undefined}
                            onChange={(e) => void alternar(m, e.target.checked)}
                          />
                          <span className={estilos.textoContar}>Contar no painel</span>
                        </label>
                      </td>
                      <td role="cell" className={estilos.celulaAcoes}>
                        <div className={estilos.acoes}>
                          <Link to={`/musica/${m.id}/editar`} aria-label={`Editar ${m.titulo}`} className={estilos.editar}>
                            <Pencil size={20} aria-hidden="true" />
                            Editar
                          </Link>
                          <button
                            type="button"
                            id={`apagar-${m.id}`}
                            aria-label={`Apagar ${m.titulo}`}
                            className={estilos.apagar}
                            onClick={() => setAlvo(m)}
                          >
                            <Trash2 size={20} aria-hidden="true" />
                            Apagar
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        </>
      )}
      <DialogoApagarMusica musica={alvo} aoFechar={fecharConfirmacao} aoApagar={aoApagar} />
    </main>
  )
}
