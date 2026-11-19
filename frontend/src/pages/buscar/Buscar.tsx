import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { buscarMusicas, listarGeneros } from '../../api/musicas'
import { buscarPlaylistsPublicas } from '../../api/playlists'
import type { Genero, MusicaResumo, OpcaoResponse, Pagina, PlaylistResumo } from '../../api/tipos'
import Campo from '../../components/Campo'
import Carregando from '../../components/Carregando'
import EsqueletoMusicas from '../../components/EsqueletoMusicas'
import EstadoVazio from '../../components/EstadoVazio'
import ListaMusicas from '../../components/ListaMusicas'
import { useTituloPagina } from '../../components/tituloPagina'
import estilosPagina from '../../components/Pagina.module.css'
import estilos from './Buscar.module.css'

const ESPERA_MS = 300
const MENSAGEM_ERRO = 'Não foi possível buscar agora. Tente de novo.'
const DICA_CURTA = 'Digite pelo menos 2 letras.'

type Aba = 'musicas' | 'playlists'

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'musicas', rotulo: 'Músicas' },
  { id: 'playlists', rotulo: 'Playlists' },
]
type Situacao = 'carregando' | 'ok' | 'erro'

type SecaoPublicadas = { itens: MusicaResumo[]; pagina: number; totalPaginas: number }
type SecaoPopulares = { itens: MusicaResumo[]; pagina: number; temMais: boolean }

function mensagemDe(e: unknown): string {
  return e instanceof ErroApi && e.message ? e.message : MENSAGEM_ERRO
}

function unirPorId(atuais: MusicaResumo[], novas: MusicaResumo[]): MusicaResumo[] {
  const vistos = new Set(atuais.map((m) => m.id))
  return [...atuais, ...novas.filter((m) => !vistos.has(m.id))]
}

export default function Buscar() {
  useTituloPagina('Buscar músicas')

  const [entrada, setEntrada] = useState('')
  const [termo, setTermo] = useState('')
  const [genero, setGenero] = useState<Genero | null>(null)
  const [aba, setAba] = useState<Aba>('musicas')
  const [generos, setGeneros] = useState<OpcaoResponse[]>([])

  const campoRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    campoRef.current?.querySelector('input')?.focus()
  }, [])

  useEffect(() => {
    let ativo = true
    listarGeneros()
      .then((lista) => {
        if (ativo) setGeneros(lista)
      })
      .catch(() => {
        // sem os chips a busca por texto segue funcionando; o cartão mostra o valor cru
      })
    return () => {
      ativo = false
    }
  }, [])

  // Debounce: o termo só vale depois de 300 ms sem digitar.
  useEffect(() => {
    const id = setTimeout(() => setTermo(entrada.trim()), ESPERA_MS)
    return () => clearTimeout(id)
  }, [entrada])

  const rotulos = useMemo(() => Object.fromEntries(generos.map((g) => [g.valor, g.rotulo])), [generos])
  const curto = termo.length === 1

  // Limpa na hora (sem esperar o debounce) e devolve o foco ao campo para digitar outra coisa.
  const limparBusca = useCallback(() => {
    setEntrada('')
    setTermo('')
    campoRef.current?.querySelector('input')?.focus()
  }, [])

  // Padrão ARIA de abas: setas, Home e End movem foco e seleção juntos.
  function aoTeclarAba(e: KeyboardEvent<HTMLButtonElement>) {
    const indice = ABAS.findIndex((item) => item.id === aba)
    let destino = -1
    if (e.key === 'ArrowRight') destino = (indice + 1) % ABAS.length
    else if (e.key === 'ArrowLeft') destino = (indice - 1 + ABAS.length) % ABAS.length
    else if (e.key === 'Home') destino = 0
    else if (e.key === 'End') destino = ABAS.length - 1
    if (destino < 0) return
    e.preventDefault()
    setAba(ABAS[destino].id)
    document.getElementById(`aba-${ABAS[destino].id}`)?.focus()
  }

  return (
    <main className={estilosPagina.pagina}>
      <h1 className={estilosPagina.titulo}>Buscar músicas</h1>

      <div className={estilos.busca} ref={campoRef}>
        <Campo
          rotulo="Buscar músicas"
          type="search"
          value={entrada}
          onChange={(e) => setEntrada(e.target.value)}
          placeholder="Título, artista ou playlist"
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>

      <div className={estilos.abas} role="tablist" aria-label="O que buscar">
        {ABAS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`aba-${item.id}`}
            aria-selected={aba === item.id}
            aria-controls={`painel-${item.id}`}
            tabIndex={aba === item.id ? 0 : -1}
            className={estilos.aba}
            onClick={() => setAba(item.id)}
            onKeyDown={aoTeclarAba}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      {aba === 'musicas' && generos.length > 0 && (
        <ul className={estilos.chips} aria-label="Gênero">
          {generos.map((g) => (
            <li key={g.valor}>
              <button
                type="button"
                className={estilos.chip}
                aria-pressed={genero === g.valor}
                onClick={() => setGenero(genero === g.valor ? null : (g.valor as Genero))}
              >
                {g.rotulo}
              </button>
            </li>
          ))}
        </ul>
      )}

      {ABAS.map((item) => (
        <div
          key={item.id}
          id={`painel-${item.id}`}
          role="tabpanel"
          aria-labelledby={`aba-${item.id}`}
          hidden={aba !== item.id}
          className={estilos.painel}
        >
          {aba !== item.id ? null : curto ? (
            <p className={estilos.dica} role="status">
              {DICA_CURTA}
            </p>
          ) : item.id === 'musicas' ? (
            <PainelMusicas
              termo={termo}
              genero={genero}
              rotulos={rotulos}
              rotuloGenero={genero ? rotulos[genero] : undefined}
              aoLimparBusca={limparBusca}
              aoLimparGenero={() => setGenero(null)}
            />
          ) : (
            <PainelPlaylists termo={termo} aoLimparBusca={limparBusca} />
          )}
        </div>
      ))}
    </main>
  )
}

type PropsMusicas = {
  termo: string
  genero: Genero | null
  rotulos: Record<string, string>
  rotuloGenero?: string
  aoLimparBusca: () => void
  aoLimparGenero: () => void
}

function PainelMusicas({ termo, genero, rotulos, rotuloGenero, aoLimparBusca, aoLimparGenero }: PropsMusicas) {
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [erro, setErro] = useState('')
  const [publicadas, setPublicadas] = useState<SecaoPublicadas>({ itens: [], pagina: 0, totalPaginas: 0 })
  const [populares, setPopulares] = useState<SecaoPopulares>({ itens: [], pagina: 0, temMais: false })
  const [externoIndisponivel, setExternoIndisponivel] = useState(false)
  const [maisPublicadas, setMaisPublicadas] = useState(false)
  const [maisPopulares, setMaisPopulares] = useState(false)
  const [erroMais, setErroMais] = useState('')
  const [avisoMais, setAvisoMais] = useState(false)

  // Cada busca nova ganha um número; resposta de número antigo é descartada.
  const ultima = useRef(0)

  const filtros = useMemo(() => ({ q: termo, genero: genero ?? undefined }), [termo, genero])

  useEffect(() => {
    const numero = ++ultima.current
    setSituacao('carregando')
    setErro('')
    setErroMais('')
    setAvisoMais(false)
    setMaisPublicadas(false)
    setMaisPopulares(false)
    buscarMusicas(filtros)
      .then((r) => {
        if (numero !== ultima.current) return
        setPublicadas({ itens: r.publicadas.conteudo, pagina: r.publicadas.pagina, totalPaginas: r.publicadas.totalPaginas })
        setPopulares({ itens: r.jamendo.itens, pagina: r.jamendo.pagina, temMais: r.jamendo.temMais })
        setExternoIndisponivel(r.externoIndisponivel)
        setSituacao('ok')
      })
      .catch((e: unknown) => {
        if (numero !== ultima.current) return
        setErro(mensagemDe(e))
        setSituacao('erro')
      })
  }, [filtros])

  const carregarMaisPublicadas = useCallback(() => {
    const numero = ultima.current
    setMaisPublicadas(true)
    setErroMais('')
    buscarMusicas({ ...filtros, page: publicadas.pagina + 1 })
      .then((r) => {
        if (numero !== ultima.current) return
        setPublicadas((s) => ({
          itens: unirPorId(s.itens, r.publicadas.conteudo),
          pagina: r.publicadas.pagina,
          totalPaginas: r.publicadas.totalPaginas,
        }))
        setMaisPublicadas(false)
      })
      .catch((e: unknown) => {
        if (numero !== ultima.current) return
        setErroMais(mensagemDe(e))
        setMaisPublicadas(false)
      })
  }, [filtros, publicadas.pagina])

  const carregarMaisPopulares = useCallback(() => {
    const numero = ultima.current
    setMaisPopulares(true)
    setErroMais('')
    buscarMusicas({ ...filtros, paginaJamendo: populares.pagina + 1 })
      .then((r) => {
        if (numero !== ultima.current) return
        if (r.externoIndisponivel) {
          // Mantém o que já carregou; só avisa e some o botão.
          setPopulares((s) => ({ ...s, temMais: false }))
          setAvisoMais(true)
        } else {
          setPopulares((s) => ({
            itens: unirPorId(s.itens, r.jamendo.itens),
            pagina: r.jamendo.pagina,
            temMais: r.jamendo.temMais,
          }))
        }
        setMaisPopulares(false)
      })
      .catch((e: unknown) => {
        if (numero !== ultima.current) return
        setErroMais(mensagemDe(e))
        setMaisPopulares(false)
      })
  }, [filtros, populares.pagina])

  if (situacao === 'carregando') return <EsqueletoMusicas rotulo="Buscando músicas…" />
  if (situacao === 'erro') {
    return (
      <p className={estilos.erro} role="alert">
        {erro}
      </p>
    )
  }

  const semResultado = publicadas.itens.length === 0 && populares.itens.length === 0 && !externoIndisponivel
  const buscando = termo !== '' || genero !== null
  if (semResultado) {
    if (!buscando) {
      return (
        <EstadoVazio
          titulo="Nenhuma música ainda"
          texto="Quando alguém publicar uma música, ela aparece aqui."
          acao={
            <Link to="/publicar" className={estilos.primario}>
              Publicar música
            </Link>
          }
        />
      )
    }
    const alvo = termo ? `“${termo}”` : (rotuloGenero ?? 'este gênero')
    return (
      <EstadoVazio
        titulo={`Nada encontrado para ${alvo}`}
        texto={
          termo && genero
            ? `Tente outro nome ou tire o filtro de ${rotuloGenero ?? 'gênero'}.`
            : 'Tente outro nome ou outro gênero.'
        }
        acao={
          <>
            {termo && (
              <button type="button" className={estilos.mais} onClick={aoLimparBusca}>
                Limpar busca
              </button>
            )}
            {genero && (
              <button type="button" className={estilos.mais} onClick={aoLimparGenero}>
                Tirar filtro de {rotuloGenero ?? 'gênero'}
              </button>
            )}
          </>
        }
      />
    )
  }

  const temMaisPublicadas = publicadas.pagina + 1 < publicadas.totalPaginas
  const mostraPopulares = populares.itens.length > 0

  return (
    <div className={estilos.secoes}>
      <section aria-labelledby="titulo-publicadas" className={estilos.secao}>
        <h2 id="titulo-publicadas" className={estilos.tituloSecao}>
          Publicadas Aqui
        </h2>
        <ListaMusicas
          musicas={publicadas.itens}
          rotulos={rotulos}
          vazio={
            <div className={estilos.semPublicadas}>
              <p className={estilos.dica}>
                {buscando ? 'Nenhuma música publicada aqui bate com a busca.' : 'Ainda não há músicas publicadas aqui.'}
              </p>
              <Link to="/publicar" className={estilos.link}>
                Publicar música
              </Link>
            </div>
          }
        />
        {temMaisPublicadas && (
          <button type="button" className={estilos.mais} onClick={carregarMaisPublicadas} disabled={maisPublicadas}>
            {maisPublicadas ? 'Carregando…' : 'Mostrar mais'}
          </button>
        )}
      </section>

      {externoIndisponivel && (
        <p className={estilos.aviso} role="status">
          O Jamendo não respondeu. Mostrando só as músicas publicadas aqui.
        </p>
      )}

      {avisoMais && (
        <p className={estilos.aviso} role="status">
          O Jamendo não respondeu. Não foi possível carregar mais músicas populares.
        </p>
      )}

      {!externoIndisponivel && mostraPopulares && (
        <section aria-labelledby="titulo-populares" className={estilos.secao}>
          <h2 id="titulo-populares" className={estilos.tituloSecao}>
            Músicas Populares
          </h2>
          <ListaMusicas musicas={populares.itens} rotulos={rotulos} vazio={null} />
          {populares.temMais && (
            <button type="button" className={estilos.mais} onClick={carregarMaisPopulares} disabled={maisPopulares}>
              {maisPopulares ? 'Carregando…' : 'Mostrar mais'}
            </button>
          )}
        </section>
      )}

      {erroMais && (
        <p className={estilos.erro} role="alert">
          {erroMais}
        </p>
      )}
    </div>
  )
}

function PainelPlaylists({ termo, aoLimparBusca }: { termo: string; aoLimparBusca: () => void }) {
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [erro, setErro] = useState('')
  const [itens, setItens] = useState<PlaylistResumo[]>([])
  const [pagina, setPagina] = useState<Pick<Pagina<PlaylistResumo>, 'pagina' | 'totalPaginas'>>({ pagina: 0, totalPaginas: 0 })
  const [carregandoMais, setCarregandoMais] = useState(false)
  const ultima = useRef(0)

  useEffect(() => {
    const numero = ++ultima.current
    setSituacao('carregando')
    buscarPlaylistsPublicas(termo)
      .then((r) => {
        if (numero !== ultima.current) return
        setItens(r.conteudo)
        setPagina({ pagina: r.pagina, totalPaginas: r.totalPaginas })
        setSituacao('ok')
      })
      .catch((e: unknown) => {
        if (numero !== ultima.current) return
        setErro(mensagemDe(e))
        setSituacao('erro')
      })
  }, [termo])

  function mostrarMais() {
    const numero = ultima.current
    setCarregandoMais(true)
    buscarPlaylistsPublicas(termo, pagina.pagina + 1)
      .then((r) => {
        if (numero !== ultima.current) return
        setItens((atuais) => {
          const vistos = new Set(atuais.map((p) => p.id))
          return [...atuais, ...r.conteudo.filter((p) => !vistos.has(p.id))]
        })
        setPagina({ pagina: r.pagina, totalPaginas: r.totalPaginas })
        setCarregandoMais(false)
      })
      .catch((e: unknown) => {
        if (numero !== ultima.current) return
        setErro(mensagemDe(e))
        setSituacao('erro')
        setCarregandoMais(false)
      })
  }

  if (situacao === 'carregando') return <Carregando />
  if (situacao === 'erro') {
    return (
      <p className={estilos.erro} role="alert">
        {erro}
      </p>
    )
  }
  if (itens.length === 0) {
    return termo ? (
      <EstadoVazio
        titulo={`Nenhuma playlist chamada “${termo}”`}
        texto="A busca mostra só playlists públicas. Tente outro nome."
        acao={
          <button type="button" className={estilos.mais} onClick={aoLimparBusca}>
            Limpar busca
          </button>
        }
      />
    ) : (
      <EstadoVazio
        titulo="Nenhuma playlist pública ainda"
        texto="Crie uma playlist e deixe-a pública para que outras pessoas a encontrem aqui."
        acao={
          <Link to="/playlists" className={estilos.primario}>
            Criar playlist
          </Link>
        }
      />
    )
  }

  return (
    <div className={estilos.secao}>
      <ul className={estilos.playlists}>
        {itens.map((p) => (
          <li key={p.id}>
            <Link to={`/playlist/${p.id}`} className={estilos.playlist}>
              <span className={estilos.playlistNome}>{p.nome}</span>
              <span className={estilos.playlistMeta}>
                de @{p.donoUsername} · {p.totalMusicas} {p.totalMusicas === 1 ? 'música' : 'músicas'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {pagina.pagina + 1 < pagina.totalPaginas && (
        <button type="button" className={estilos.mais} onClick={mostrarMais} disabled={carregandoMais}>
          {carregandoMais ? 'Carregando…' : 'Mostrar mais'}
        </button>
      )}
    </div>
  )
}
