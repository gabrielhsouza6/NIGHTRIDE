import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ErroApi } from '../../api/cliente'
import {
  apagarMusica,
  editarMusica,
  listarGeneros,
  obterLetra,
  obterMusica,
  publicarMusica,
  urlCapa,
  type DadosMusica,
} from '../../api/musicas'
import type { Genero, MusicaDetalhe, OpcaoResponse } from '../../api/tipos'
import Campo from '../../components/Campo'
import campoEstilos from '../../components/Campo.module.css'
import Carregando from '../../components/Carregando'
import EstadoVazio from '../../components/EstadoVazio'
import { useTituloPagina } from '../../components/tituloPagina'
import paginaEstilos from '../../components/Pagina.module.css'
import { lerDuracao } from './lerDuracao'
import estilos from './Publicar.module.css'
import { prepararEnvio } from './prepararEnvio'
import SecaoLetra, { type MudancaLetra } from './SecaoLetra'

const MSG_AUDIO = 'Envie um arquivo MP3, OGG, WAV ou M4A de até 20 MB.'
const MSG_CAPA = 'Envie uma imagem JPEG, PNG ou WebP de até 5 MB.'
const MSG_DURACAO = 'Não conseguimos ler este áudio. Tente MP3, OGG, WAV ou M4A.'
const MSG_REDE = 'Não foi possível falar com o servidor. Confira sua conexão e tente de novo.'

const EXT_AUDIO = ['mp3', 'ogg', 'wav', 'm4a']
const EXT_CAPA = ['jpg', 'jpeg', 'png', 'webp']
const MB = 1024 * 1024

function extensaoValida(arquivo: File, aceitas: string[]): boolean {
  const ext = arquivo.name.split('.').pop()?.toLowerCase() ?? ''
  return aceitas.includes(ext)
}

type Carga =
  | { tipo: 'carregando' }
  | { tipo: 'ausente' }
  | { tipo: 'negado' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'ok'; generos: OpcaoResponse[]; detalhe: MusicaDetalhe | null; letra: string; sincronizada: string | null }

export default function Publicar() {
  const { id: idParam } = useParams()
  const editando = idParam !== undefined
  const id = Number(idParam)
  const [carga, setCarga] = useState<Carga>({ tipo: 'carregando' })
  const [tentativa, setTentativa] = useState(0)
  const titulo = carga.tipo === 'ok' && carga.detalhe ? carga.detalhe.titulo : 'Editar música'
  useTituloPagina(editando ? titulo : 'Publicar música')

  useEffect(() => {
    if (editando && (!Number.isInteger(id) || id <= 0)) {
      setCarga({ tipo: 'ausente' })
      return
    }
    let ativo = true
    setCarga({ tipo: 'carregando' })
    const generos = listarGeneros()
    // Se o detalhe falhar antes de os gêneros resolverem, evita rejeição sem tratamento.
    generos.catch(() => undefined)

    async function carregar(): Promise<Carga> {
      if (!editando) return { tipo: 'ok', generos: await generos, detalhe: null, letra: '', sincronizada: null }
      // Falha ao ler a letra derruba o carregamento: salvar com o campo vazio apagaria a letra.
      const letra = obterLetra(id)
      letra.catch(() => undefined)
      const detalhe = await obterMusica(id)
      if (!detalhe.souPublicador || detalhe.origem === 'JAMENDO') return { tipo: 'negado' }
      const lida = await letra
      return { tipo: 'ok', generos: await generos, detalhe, letra: lida.letra ?? '', sincronizada: lida.sincronizada }
    }

    carregar()
      .then((resultado) => {
        if (ativo) setCarga(resultado)
      })
      .catch((e: unknown) => {
        if (!ativo) return
        if (e instanceof ErroApi && e.status === 404) setCarga({ tipo: 'ausente' })
        else {
          setCarga({
            tipo: 'erro',
            mensagem: e instanceof ErroApi && e.message ? e.message : MSG_REDE,
          })
        }
      })
    return () => {
      ativo = false
    }
  }, [editando, id, tentativa])

  if (carga.tipo === 'carregando') {
    return (
      <main className={paginaEstilos.pagina}>
        <Carregando />
      </main>
    )
  }
  if (carga.tipo === 'ausente') {
    return (
      <main className={paginaEstilos.pagina}>
        <EstadoVazio
          titulo="Esta música não está mais disponível."
          texto="Ela pode ter sido removida."
          acao={
            <Link to="/buscar" className={estilos.secundario}>
              Buscar músicas
            </Link>
          }
        />
      </main>
    )
  }
  if (carga.tipo === 'negado') {
    return (
      <main className={paginaEstilos.pagina}>
        <EstadoVazio
          titulo="Só quem publicou pode editar esta música."
          texto="Você pode ouvir e guardar a música, mas não alterar os dados dela."
          acao={
            <Link to={`/musica/${id}`} className={estilos.secundario}>
              Voltar para a música
            </Link>
          }
        />
      </main>
    )
  }
  if (carga.tipo === 'erro') {
    return (
      <main className={paginaEstilos.pagina}>
        <div className={estilos.falha}>
          <p className={estilos.alerta} role="alert">
            {carga.mensagem}
          </p>
          <button type="button" className={estilos.secundario} onClick={() => setTentativa((n) => n + 1)}>
            Tentar de novo
          </button>
        </div>
      </main>
    )
  }
  return (
    <Formulario
      generos={carga.generos}
      detalhe={carga.detalhe}
      letraInicial={carga.letra}
      sincronizadaInicial={carga.sincronizada}
    />
  )
}

type PropsFormulario = {
  generos: OpcaoResponse[]
  detalhe: MusicaDetalhe | null
  letraInicial: string
  sincronizadaInicial: string | null
}

function Formulario({ generos, detalhe, letraInicial, sincronizadaInicial }: PropsFormulario) {
  const navegar = useNavigate()
  const editando = detalhe !== null
  const [titulo, setTitulo] = useState(detalhe?.titulo ?? '')
  const [artista, setArtista] = useState(detalhe?.artista ?? '')
  const [genero, setGenero] = useState<string>(detalhe?.genero ?? generos[0]?.valor ?? 'OUTRO')
  // A seção Letra guarda o texto e os tempos; aqui fica só o que ela devolveu por último, para validar e enviar.
  const [letraForm, setLetraForm] = useState<MudancaLetra>({
    letra: letraInicial,
    versos: null,
    faltando: 0,
    modo: 'modelo',
  })
  const letra = letraForm.letra
  const [permiteDownload, setPermiteDownload] = useState(detalhe?.permiteDownload ?? true)
  const [audio, setAudio] = useState<File | null>(null)
  const [capa, setCapa] = useState<File | null>(null)
  const [removerCapa, setRemoverCapa] = useState(false)
  const [previa, setPrevia] = useState<string | null>(null)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [alerta, setAlerta] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [falhas, setFalhas] = useState(0)
  const [confirmando, setConfirmando] = useState(false)
  const [apagando, setApagando] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const alertaRef = useRef<HTMLParagraphElement>(null)
  const cancelarRef = useRef<HTMLButtonElement>(null)
  const apagarRef = useRef<HTMLButtonElement>(null)
  const voltarFoco = useRef(false)

  // Prévia da capa escolhida; a URL temporária é revogada ao trocar e ao sair.
  useEffect(() => {
    if (!capa || !extensaoValida(capa, EXT_CAPA)) {
      setPrevia(null)
      return
    }
    const url = URL.createObjectURL(capa)
    setPrevia(url)
    return () => URL.revokeObjectURL(url)
  }, [capa])

  // Depois de uma falha, o foco vai ao primeiro campo inválido ou ao aviso do topo.
  useEffect(() => {
    if (falhas === 0) return
    const invalido = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalido="true"]')
    ;(invalido ?? alertaRef.current)?.focus()
  }, [falhas])

  useEffect(() => {
    if (confirmando) cancelarRef.current?.focus()
    else if (voltarFoco.current) {
      voltarFoco.current = false
      apagarRef.current?.focus()
    }
  }, [confirmando])

  const capaAtual = editando && !removerCapa && detalhe.temCapa ? urlCapa(detalhe) : null
  const imagemCapa = previa ?? capaAtual

  function validar(): Record<string, string> {
    const faltando: Record<string, string> = {}
    if (!editando && !audio) faltando.audio = 'Escolha o arquivo de áudio da música.'
    else if (audio && (!extensaoValida(audio, EXT_AUDIO) || audio.size > 20 * MB)) faltando.audio = MSG_AUDIO
    if (capa && (!extensaoValida(capa, EXT_CAPA) || capa.size > 5 * MB)) faltando.capa = MSG_CAPA
    if (!titulo.trim()) faltando.titulo = 'Informe o título da música.'
    else if (titulo.trim().length > 120) faltando.titulo = 'O título pode ter até 120 caracteres.'
    if (artista.trim().length > 120) faltando.artista = 'O artista pode ter até 120 caracteres.'
    if (letra.length > 20000) faltando.letra = 'A letra pode ter até 20.000 caracteres.'
    else if (letra.trim() && letraForm.modo === 'manual' && letraForm.faltando > 0)
      faltando.letra = `Marque o tempo de todas as palavras (faltam ${letraForm.faltando}).`
    return faltando
  }

  function aplicarErroApi(e: unknown) {
    if (!(e instanceof ErroApi)) {
      setAlerta(MSG_REDE)
      return
    }
    const mapeados: Record<string, string> = {}
    const outros: string[] = []
    for (const [campo, mensagem] of Object.entries(e.campos)) {
      if (campo === 'duracaoSegundos') mapeados.audio = mapeados.audio ?? mensagem
      else if (['audio', 'capa', 'titulo', 'artista', 'genero', 'letra'].includes(campo)) mapeados[campo] = mensagem
      else outros.push(mensagem)
    }
    setErros(mapeados)
    setAlerta(Object.keys(mapeados).length === 0 || outros.length > 0 ? [e.message, ...outros].join(' ') : null)
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando || apagando) return
    setAlerta(null)
    const faltando = validar()
    setErros(faltando)
    if (Object.keys(faltando).length > 0) {
      setFalhas((n) => n + 1)
      return
    }

    setEnviando(true)
    try {
      let duracaoSegundos = detalhe?.duracaoSegundos ?? 0
      if (!audio && detalhe && detalhe.duracaoSegundos == null) {
        setErros({ audio: 'Não sabemos a duração desta música. Escolha o arquivo de áudio de novo.' })
        setEnviando(false)
        setFalhas((n) => n + 1)
        return
      }
      if (audio) {
        try {
          duracaoSegundos = await lerDuracao(audio)
        } catch {
          setErros({ audio: MSG_DURACAO })
          setEnviando(false)
          setFalhas((n) => n + 1)
          return
        }
      }
      // Os tempos só saem depois de conferidos contra a duração: o servidor os recusaria sem dizer por quê.
      let letraSincronizada: string | undefined
      if (letra.trim() && letraForm.versos) {
        const envio = prepararEnvio(letraForm.versos, duracaoSegundos, letraForm.modo)
        if (!envio.ok) {
          setErros({ letra: envio.mensagem })
          setEnviando(false)
          setFalhas((n) => n + 1)
          return
        }
        letraSincronizada = envio.lrc ?? undefined
      }
      const dados: DadosMusica = {
        titulo: titulo.trim(),
        artista: artista.trim() || undefined,
        genero: genero as Genero,
        letra: letra.trim() ? letra : undefined,
        letraSincronizada,
        permiteDownload,
        duracaoSegundos,
        removerCapa: removerCapa && !capa,
      }
      const salva = detalhe
        ? await editarMusica(detalhe.id, dados, audio ?? undefined, capa ?? undefined)
        : await publicarMusica(dados, audio as File, capa ?? undefined)
      navegar(`/musica/${salva.id}`)
    } catch (e) {
      aplicarErroApi(e)
      setEnviando(false)
      setFalhas((n) => n + 1)
    }
  }

  async function apagar() {
    if (!detalhe || apagando) return
    setApagando(true)
    setAlerta(null)
    try {
      await apagarMusica(detalhe.id)
      navegar('/painel')
    } catch (e) {
      voltarFoco.current = false
      setConfirmando(false)
      setApagando(false)
      setAlerta(e instanceof ErroApi && e.message ? e.message : MSG_REDE)
      setFalhas((n) => n + 1)
    }
  }

  function mudouLetra(nova: MudancaLetra) {
    // Só limpa o erro quando algo mudou de verdade: a seção avisa também quando apenas remonta.
    if (
      nova.letra !== letraForm.letra ||
      nova.versos !== letraForm.versos ||
      nova.faltando !== letraForm.faltando ||
      nova.modo !== letraForm.modo
    ) {
      setLetraForm(nova)
      limpar('letra')
    }
  }

  function limpar(campo: string) {
    setErros((atual) => {
      if (!atual[campo]) return atual
      const { [campo]: _removido, ...resto } = atual
      return resto
    })
  }

  const ocupado = enviando || apagando
  const rotuloEnvio = editando ? 'Salvar alterações' : 'Publicar música'

  return (
    <main className={`${paginaEstilos.pagina} ${estilos.pagina}`}>
      <h1 className={paginaEstilos.titulo}>{editando ? 'Editar música' : 'Publicar música'}</h1>
      <form ref={formRef} className={estilos.formulario} onSubmit={enviar} noValidate aria-busy={ocupado}>
        {alerta && (
          <p ref={alertaRef} tabIndex={-1} role="alert" className={estilos.alerta}>
            {alerta}
          </p>
        )}

        <Secao titulo="Áudio" texto="A duração é lida do arquivo, não precisa digitar.">
          <CampoArquivo
            rotulo={editando ? 'Trocar o áudio' : 'Arquivo de áudio'}
            dica={
              editando
                ? 'Opcional. Sem outro arquivo, o áudio atual continua.'
                : 'MP3, OGG, WAV ou M4A, até 20 MB.'
            }
            accept=".mp3,.ogg,.wav,.m4a,audio/*"
            erro={erros.audio}
            nome={audio?.name}
            desabilitado={ocupado}
            onEscolher={(arquivo) => {
              setAudio(arquivo)
              limpar('audio')
            }}
          />
        </Secao>

        <Secao titulo="Dados">
          <Campo
            rotulo="Título"
            name="titulo"
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value)
              limpar('titulo')
            }}
            erro={erros.titulo}
            autoComplete="off"
            readOnly={ocupado}
          />
          <Campo
            rotulo="Artista"
            name="artista"
            value={artista}
            onChange={(e) => {
              setArtista(e.target.value)
              limpar('artista')
            }}
            erro={erros.artista}
            dica="Se ficar vazio, usamos seu nome."
            autoComplete="off"
            readOnly={ocupado}
          />
          <CampoSelecao
            rotulo="Gênero"
            value={genero}
            opcoes={generos}
            erro={erros.genero}
            desabilitado={ocupado}
            onChange={(valor) => {
              setGenero(valor)
              limpar('genero')
            }}
          />
        </Secao>

        <Secao
          titulo="Letra"
          texto="Opcional. Com o tempo de cada palavra, a letra acompanha a música na janela de reprodução."
          larga
        >
          <SecaoLetra
            audio={audio}
            musicaId={detalhe?.id ?? null}
            letraInicial={letraInicial}
            sincronizadaInicial={sincronizadaInicial}
            erro={erros.letra}
            onMudar={mudouLetra}
          />
        </Secao>

        <Secao titulo="Capa" texto="Opcional. Sem capa, mostramos as iniciais do título.">
          <div className={estilos.capa}>
            <div className={estilos.moldura}>
              {imagemCapa ? (
                <img src={imagemCapa} alt="Prévia da capa" width={160} height={160} className={estilos.previa} />
              ) : (
                <span className={estilos.semCapa}>Sem capa</span>
              )}
            </div>
            <div className={estilos.capaCampos}>
              <CampoArquivo
                rotulo="Arquivo da capa"
                dica="JPEG, PNG ou WebP, até 5 MB."
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                erro={erros.capa}
                nome={capa?.name}
                desabilitado={ocupado}
                onEscolher={(arquivo) => {
                  setCapa(arquivo)
                  if (arquivo) setRemoverCapa(false)
                  limpar('capa')
                }}
              />
              {editando && detalhe.temCapa && !capa && (
                <Caixa
                  rotulo="Remover capa"
                  marcado={removerCapa}
                  desabilitado={ocupado}
                  onChange={setRemoverCapa}
                />
              )}
            </div>
          </div>
        </Secao>

        <Secao titulo="Download">
          <Caixa
            rotulo="Permitir que ouvintes baixem esta música"
            marcado={permiteDownload}
            desabilitado={ocupado}
            onChange={setPermiteDownload}
          />
        </Secao>

        <div className={estilos.acoes}>
          <div className={estilos.acaoPrincipal}>
            <button type="submit" className={estilos.primario} aria-disabled={ocupado}>
              {enviando ? 'Enviando…' : rotuloEnvio}
            </button>
            <p className={estilos.progresso} role="status" aria-live="polite">
              {enviando ? (
                <>
                  <span className={estilos.barra} aria-hidden="true" />
                  Enviando… arquivos grandes levam um tempo.
                </>
              ) : null}
            </p>
          </div>
          {editando && !confirmando && (
            <button
              ref={apagarRef}
              type="button"
              className={estilos.perigo}
              aria-disabled={ocupado}
              onClick={() => {
                if (!ocupado) setConfirmando(true)
              }}
            >
              Apagar música
            </button>
          )}
        </div>

        {editando && confirmando && (
          <div
            className={estilos.confirmacao}
            role="alertdialog"
            aria-label="Confirmar exclusão"
            aria-describedby="texto-confirmacao"
          >
            <p id="texto-confirmacao" className={estilos.confirmacaoTexto}>
              {`Apagar “${detalhe.titulo}”? Isso tira a música de todas as playlists.`}
            </p>
            <div className={estilos.confirmacaoAcoes}>
              <button type="button" className={estilos.perigoCheio} aria-disabled={apagando} onClick={apagar}>
                {apagando ? 'Apagando…' : 'Sim, apagar'}
              </button>
              <button
                ref={cancelarRef}
                type="button"
                className={estilos.secundario}
                disabled={apagando}
                onClick={() => {
                  voltarFoco.current = true
                  setConfirmando(false)
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </form>
    </main>
  )
}

function Secao({
  titulo,
  texto,
  larga = false,
  children,
}: {
  titulo: string
  texto?: string
  /** Campos na largura toda da página, para seções com duas colunas (a Letra). */
  larga?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <section className={estilos.secao} aria-labelledby={id}>
      <div className={estilos.secaoCabecalho}>
        <h2 id={id} className={estilos.secaoTitulo}>
          {titulo}
        </h2>
        {texto && <p className={estilos.secaoTexto}>{texto}</p>}
      </div>
      <div className={`${estilos.secaoCampos} ${larga ? estilos.secaoLarga : ''}`}>{children}</div>
    </section>
  )
}

type PropsArquivo = {
  rotulo: string
  dica: string
  accept: string
  erro?: string
  nome?: string
  desabilitado: boolean
  onEscolher: (arquivo: File | null) => void
}

function CampoArquivo({ rotulo, dica, accept, erro, desabilitado, onEscolher }: PropsArquivo) {
  const id = useId()
  const descricao = `${id}-dica${erro ? ` ${id}-erro` : ''}`
  return (
    <div className={campoEstilos.campo}>
      <label htmlFor={id} className={campoEstilos.rotulo}>
        {rotulo}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        className={`${estilos.arquivo} ${erro ? campoEstilos.comErro : ''}`}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao}
        disabled={desabilitado}
        onChange={(e) => onEscolher(e.target.files?.[0] ?? null)}
      />
      <p id={`${id}-dica`} className={campoEstilos.dica}>
        {dica}
      </p>
      {erro && (
        <p id={`${id}-erro`} className={campoEstilos.erro}>
          {erro}
        </p>
      )}
    </div>
  )
}

type PropsSelecao = {
  rotulo: string
  value: string
  opcoes: OpcaoResponse[]
  erro?: string
  desabilitado: boolean
  onChange: (valor: string) => void
}

function CampoSelecao({ rotulo, value, opcoes, erro, desabilitado, onChange }: PropsSelecao) {
  const id = useId()
  return (
    <div className={campoEstilos.campo}>
      <label htmlFor={id} className={campoEstilos.rotulo}>
        {rotulo}
      </label>
      <select
        id={id}
        value={value}
        className={`${campoEstilos.entrada} ${estilos.selecao} ${erro ? campoEstilos.comErro : ''}`}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        disabled={desabilitado}
        onChange={(e) => onChange(e.target.value)}
      >
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.rotulo}
          </option>
        ))}
      </select>
      {erro && (
        <p id={`${id}-erro`} className={campoEstilos.erro}>
          {erro}
        </p>
      )}
    </div>
  )
}

function Caixa({
  rotulo,
  marcado,
  desabilitado,
  onChange,
}: {
  rotulo: string
  marcado: boolean
  desabilitado: boolean
  onChange: (marcado: boolean) => void
}) {
  return (
    <label className={estilos.caixa}>
      <input type="checkbox" checked={marcado} disabled={desabilitado} onChange={(e) => onChange(e.target.checked)} />
      <span>{rotulo}</span>
    </label>
  )
}
