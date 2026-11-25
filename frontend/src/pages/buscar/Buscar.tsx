import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { buscarMusicas, listarGeneros } from '../../api/musicas'
import { buscarPlaylistsPublicas } from '../../api/playlists'
import type { Genero, MusicaResumo, OpcaoResponse, OrdemBusca, Pagina, PlaylistResumo } from '../../api/tipos'
import Campo from '../../components/Campo'
import { EsqueletoParadas, EsqueletoPlaylists } from '../../components/EsqueletosBusca'
import EstadoVazio from '../../components/EstadoVazio'
import ItemPlaylist, { ListaPlaylists } from '../../components/ItemPlaylist'
import { totalMusicas } from '../../components/totalMusicas'
import ParadasMusicas from '../../components/ParadasMusicas'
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
const ORDEM_PADRAO: OrdemBusca = 'MAIS_TOCADAS'
type Situacao = 'carregando' | 'ok' | 'erro'

// "Mais tocadas" primeiro: é a ordem padrão do servidor.
const ORDENS: { id: OrdemBusca; rotulo: string }[] = [
  { id: 'MAIS_TOCADAS', rotulo: 'Mais tocadas' },
  { id: 'RELEVANCIA', rotulo: 'Relevância' },
  { id: 'NOME', rotulo: 'Nome' },
  { id: 'RECENTES', rotulo: 'Mais recentes' },
]

function abaDe(valor: string | null): Aba {
  return valor === 'playlists' ? 'playlists' : 'musicas'
}

function ordemDe(valor: string | null): OrdemBusca {
  return ORDENS.some((o) => o.id === valor) ? (valor as OrdemBusca) : ORDEM_PADRAO
}

function mensagemDe(e: unknown): string {
  return e instanceof ErroApi && e.message ? e.message : MENSAGEM_ERRO
}

function unirPorId(atuais: MusicaResumo[], novas: MusicaResumo[]): MusicaResumo[] {
  const vistos = new Set(atuais.map((m) => m.id))
  return [...atuais, ...novas.filter((m) => !vistos.has(m.id))]
}

export default function Buscar() {
  useTituloPagina('Buscar músicas')

  // O endereço é a fonte única do estado da busca; o campo só guarda o que está sendo digitado.
  const [params, setParams] = useSearchParams()
  const termo = (params.get('q') ?? '').trim()
  const aba = abaDe(params.get('aba'))
  const ordem = ordemDe(params.get('ordem'))
  const generoParam = params.get('genero')
  const [entrada, setEntrada] = useState(termo)
  // Último q que este componente escreveu no endereço: se o q mudar para outro valor, a mudança é externa (voltar/avançar).
  const [escrito, setEscrito] = useState(termo)
  const [termoVisto, setTermoVisto] = useState(termo)
  if (termo !== termoVisto) {
    setTermoVisto(termo)
    if (termo !== escrito) {
      setEntrada(termo)
      setEscrito(termo)
    }
  }
  const [generos, setGeneros] = useState<OpcaoResponse[]>([])
  const [listaGeneros, setListaGeneros] = useState<'carregando' | 'ok' | 'falhou'>('carregando')
  // Com a lista na mão, só vale um gênero que ela conhece. Se ela falhar, vale o formato do valor (o servidor recusa o que não existir).
  // Enquanto ela não chega, o gênero do endereço espera: a busca não roda (ver aguardandoGeneros).
  const generoValido =
    generoParam !== null &&
    (listaGeneros === 'ok' ? generos.some((g) => g.valor === generoParam) : listaGeneros === 'falhou' && /^[A-Z_]+$/.test(generoParam))
  const genero = (generoValido ? generoParam : null) as Genero | null
  const aguardandoGeneros = generoParam !== null && listaGeneros === 'carregando'

  /** Troca um parâmetro; o valor padrão sai do endereço para ele ficar curto. */
  function mudar(chave: string, valor: string | null, padrao: string | null = null, substituir = false) {
      setParams(
        (atuais) => {
          const novos = new URLSearchParams(atuais)
          if (valor === null || valor === padrao || valor === '') novos.delete(chave)
          else novos.set(chave, valor)
          // Digitação ainda na espera vai junto, para a entrada nova do histórico já ter o texto atual.
          if (chave !== 'q') {
            const texto = entrada.trim()
            if (texto) novos.set('q', texto)
            else novos.delete('q')
          }
          return novos
        },
        { replace: substituir },
      )
      setEscrito(chave === 'q' ? (valor ?? '') : entrada.trim())
  }

  const campoRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    campoRef.current?.querySelector('input')?.focus()
  }, [])

  useEffect(() => {
    let ativo = true
    listarGeneros()
      .then((lista) => {
        if (!ativo) return
        setGeneros(lista)
        setListaGeneros('ok')
      })
      .catch(() => {
        // sem os chips a busca por texto segue funcionando; o cartão mostra o valor cru
        if (ativo) setListaGeneros('falhou')
      })
    return () => {
      ativo = false
    }
  }, [])

  // Debounce: o termo só vai para o endereço depois de 300 ms sem digitar (sem empilhar histórico).
  useEffect(() => {
    if (entrada.trim() === termo) return
    const id = setTimeout(() => {
      const texto = entrada.trim()
      setEscrito(texto)
      setParams(
        (atuais) => {
          const novos = new URLSearchParams(atuais)
          if (texto) novos.set('q', texto)
          else novos.delete('q')
          return novos
        },
        { replace: true },
      )
    }, ESPERA_MS)
    return () => clearTimeout(id)
  }, [entrada, termo, setParams])

  const rotulos = useMemo(() => Object.fromEntries(generos.map((g) => [g.valor, g.rotulo])), [generos])
  const curto = termo.length === 1
  const buscando = (termo !== '' && !curto) || genero !== null

  // Limpa na hora (sem esperar o debounce) e devolve o foco ao campo para digitar outra coisa.
  function limparBusca() {
    setEntrada('')
    mudar('q', null, null, true)
    campoRef.current?.querySelector('input')?.focus()
  }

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
    mudar('aba', ABAS[destino].id, 'musicas')
    document.getElementById(`aba-${ABAS[destino].id}`)?.focus()
  }

  return (
    <main className={estilosPagina.pagina}>
      <h1 className={estilosPagina.titulo}>Buscar músicas</h1>

      <div className={estilos.busca} ref={campoRef}>
        <Campo
          rotulo="Buscar músicas"
          ocultarRotulo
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
            onClick={() => mudar('aba', item.id, 'musicas')}
            onKeyDown={aoTeclarAba}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      {aba === 'musicas' && (generos.length > 0 || buscando) && (
        <div className={estilos.filtros}>
          {generos.length > 0 && (
            <ul className={estilos.chips} aria-label="Gênero">
              {generos.map((g) => (
                <li key={g.valor}>
                  <button
                    type="button"
                    className={estilos.chip}
                    aria-pressed={genero === g.valor}
                    onClick={() => mudar('genero', genero === g.valor ? null : g.valor)}
                  >
                    {g.rotulo}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {/* Sem termo nem gênero a lista é sempre "mais tocadas aqui"; a ordem só vale numa busca. */}
          {buscando && (
            <label className={estilos.ordem}>
              <span>Ordenar por</span>
              <select value={ordem} onChange={(e) => mudar('ordem', e.target.value, ORDEM_PADRAO)}>
                {ORDENS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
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
              ordem={ordem}
              aguardando={aguardandoGeneros}
              rotulos={rotulos}
              rotuloGenero={genero ? rotulos[genero] : undefined}
              aoLimparBusca={limparBusca}
              aoLimparGenero={() => mudar('genero', null)}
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
  ordem: OrdemBusca
  /** Há um gênero no endereço e a lista de gêneros ainda não chegou: não busca, mostra o esqueleto. */
  aguardando: boolean
  rotulos: Record<string, string>
  rotuloGenero?: string
  aoLimparBusca: () => void
  aoLimparGenero: () => void
}

/** De onde cada fonte continua no "Mostrar mais" (devolvido pelo servidor a cada página). */
type Cursor = { local: number; jamendo: number; temMais: boolean }

function PainelMusicas({ termo, genero, ordem, aguardando, rotulos, rotuloGenero, aoLimparBusca, aoLimparGenero }: PropsMusicas) {
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [erro, setErro] = useState('')
  const [itens, setItens] = useState<MusicaResumo[]>([])
  const [cursor, setCursor] = useState<Cursor>({ local: 0, jamendo: 0, temMais: false })
  const [externoIndisponivel, setExternoIndisponivel] = useState(false)
  const [carregandoMais, setCarregandoMais] = useState(false)
  const [erroMais, setErroMais] = useState('')

  // Cada busca nova ganha um número; resposta de número antigo é descartada.
  const ultima = useRef(0)

  const filtros = useMemo(() => ({ q: termo, genero: genero ?? undefined, ordem }), [termo, genero, ordem])

  useEffect(() => {
    if (aguardando) return
    const numero = ++ultima.current
    setSituacao('carregando')
    setErro('')
    setErroMais('')
    setCarregandoMais(false)
    buscarMusicas(filtros)
      .then((r) => {
        if (numero !== ultima.current) return
        setItens(r.itens)
        setCursor({ local: r.proximoLocal, jamendo: r.proximoJamendo, temMais: r.temMais })
        setExternoIndisponivel(r.externoIndisponivel)
        setSituacao('ok')
      })
      .catch((e: unknown) => {
        if (numero !== ultima.current) return
        setErro(mensagemDe(e))
        setSituacao('erro')
      })
  }, [filtros, aguardando])

  const carregarMais = useCallback(() => {
    const numero = ultima.current
    setCarregandoMais(true)
    setErroMais('')
    buscarMusicas({ ...filtros, local: cursor.local, jamendo: cursor.jamendo })
      .then((r) => {
        if (numero !== ultima.current) return
        setItens((atuais) => unirPorId(atuais, r.itens))
        setCursor({ local: r.proximoLocal, jamendo: r.proximoJamendo, temMais: r.temMais })
        // Se o Jamendo cair no meio, o que já veio fica; o aviso diz por que só chegam publicadas.
        if (r.externoIndisponivel) setExternoIndisponivel(true)
        setCarregandoMais(false)
      })
      .catch((e: unknown) => {
        if (numero !== ultima.current) return
        setErroMais(mensagemDe(e))
        setCarregandoMais(false)
      })
  }, [filtros, cursor])

  if (aguardando || situacao === 'carregando') return <EsqueletoParadas rotulo="Buscando músicas…" />
  if (situacao === 'erro') {
    return (
      <p className={estilos.erro} role="alert">
        {erro}
      </p>
    )
  }

  const aviso = externoIndisponivel && (
    <p className={estilos.aviso} role="status">
      O Jamendo não respondeu. Mostrando só as músicas publicadas aqui.
    </p>
  )
  const buscando = termo !== '' || genero !== null
  if (itens.length === 0 && !externoIndisponivel) {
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

  return (
    <div className={estilos.secao}>
      {aviso}
      {itens.length === 0 ? (
        <EstadoVazio
          texto={buscando ? 'Nenhuma música publicada aqui bate com a busca.' : 'Ainda não há músicas publicadas aqui.'}
        />
      ) : (
        <ParadasMusicas musicas={itens} rotulos={rotulos} />
      )}
      {cursor.temMais && (
        <button type="button" className={estilos.mais} onClick={carregarMais} disabled={carregandoMais}>
          {carregandoMais ? 'Carregando…' : 'Mostrar mais'}
        </button>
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

  if (situacao === 'carregando') return <EsqueletoPlaylists rotulo="Buscando playlists…" />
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
      <ListaPlaylists>
        {itens.map((p) => (
          <ItemPlaylist
            key={p.id}
            para={`/buscar/playlist/${p.id}`}
            state={{ deBusca: true }}
            nome={p.nome}
            meta={`de @${p.donoUsername} · ${totalMusicas(p.totalMusicas)}`}
          />
        ))}
      </ListaPlaylists>
      {pagina.pagina + 1 < pagina.totalPaginas && (
        <button type="button" className={estilos.mais} onClick={mostrarMais} disabled={carregandoMais}>
          {carregandoMais ? 'Carregando…' : 'Mostrar mais'}
        </button>
      )}
    </div>
  )
}
