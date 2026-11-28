import { ListPlus, Pause, Pencil, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { obterLetra, obterMusica, urlCapa } from '../../api/musicas'
import type { LetraOrigem, LetraResponse, MusicaDetalhe, MusicaResumo } from '../../api/tipos'
import BotaoFavorito from '../../components/BotaoFavorito'
import Carregando from '../../components/Carregando'
import DialogoAdicionarPlaylist from '../../components/DialogoAdicionarPlaylist'
import EstadoVazio from '../../components/EstadoVazio'
import { useTituloPagina } from '../../components/tituloPagina'
import estilosPagina from '../../components/Pagina.module.css'
import { useAuth } from '../../auth/AuthContext'
import { usePlayer } from '../../player/PlayerContext'
import estilos from './Musica.module.css'

const SEM_LETRA = 'Letra indisponível para esta música.'

type Situacao =
  | { tipo: 'carregando' }
  | { tipo: 'ausente' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'ok'; musica: MusicaDetalhe; letra: string | null; origemLetra: LetraOrigem | null }

/** Crédito da letra quando ela veio de fora; a de quem publicou não precisa de nota. */
function FonteLetra({ origem }: { origem: LetraOrigem | null }) {
  if (origem === 'JAMENDO') return <p className={estilos.fonteLetra}>Letra enviada pelo artista ao Jamendo.</p>
  if (origem === 'TRANSCRICAO') return <p className={estilos.fonteLetra}>Letra reconhecida automaticamente a partir do áudio; pode ter erros.</p>
  if (origem === 'LRCLIB') {
    return (
      <p className={estilos.fonteLetra}>
        Letra do{' '}
        <a href="https://lrclib.net" target="_blank" rel="noopener noreferrer" className={estilos.linkLicenca}>
          LRCLIB
        </a>
        , base aberta de letras.
      </p>
    )
  }
  return null
}

function iniciais(titulo: string): string {
  const letras = titulo
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
  return letras.toUpperCase() || '?'
}

function formatarDuracao(segundos: number): string {
  const total = Math.round(segundos)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function comoResumo(m: MusicaDetalhe): MusicaResumo {
  return {
    id: m.id,
    titulo: m.titulo,
    artista: m.artista,
    genero: m.genero,
    duracaoSegundos: m.duracaoSegundos,
    capaUrl: m.capaUrl,
    origem: m.origem,
    favorita: m.favorita,
  }
}

export default function Musica() {
  const { id: idParam } = useParams()
  const id = Number(idParam)
  const [situacao, setSituacao] = useState<Situacao>({ tipo: 'carregando' })
  const titulo = situacao.tipo === 'ok' ? situacao.musica.titulo : 'Música'
  useTituloPagina(titulo)

  useEffect(() => {
    if (!Number.isInteger(id) || id <= 0) {
      setSituacao({ tipo: 'ausente' })
      return
    }
    let ativo = true
    setSituacao({ tipo: 'carregando' })
    // Detalhe e letra em paralelo; a letra nunca derruba a página.
    const letra = obterLetra(id).catch((): LetraResponse => ({ letra: null, origem: null, sincronizada: null }))
    obterMusica(id)
      .then(async (musica) => {
        const resposta = await letra
        if (!ativo) return
        const texto = musica.temLetra === false ? null : resposta.letra?.trim() ? resposta.letra : null
        setSituacao({ tipo: 'ok', musica, letra: texto, origemLetra: texto ? resposta.origem : null })
      })
      .catch((e: unknown) => {
        if (!ativo) return
        if (e instanceof ErroApi && e.status === 404) setSituacao({ tipo: 'ausente' })
        else {
          setSituacao({
            tipo: 'erro',
            mensagem: e instanceof ErroApi && e.message ? e.message : 'Não foi possível abrir esta música. Tente de novo.',
          })
        }
      })
    return () => {
      ativo = false
    }
  }, [id])

  if (situacao.tipo === 'carregando') {
    return (
      <main className={estilosPagina.pagina}>
        <Carregando />
      </main>
    )
  }
  if (situacao.tipo === 'ausente') {
    return (
      <main className={estilosPagina.pagina}>
        <EstadoVazio
          titulo="Esta música não está mais disponível."
          texto="Ela pode ter sido removida. Busque outra para ouvir."
          acao={
            <Link to="/buscar" className={estilos.secundario}>
              Buscar músicas
            </Link>
          }
        />
      </main>
    )
  }
  if (situacao.tipo === 'erro') {
    return (
      <main className={estilosPagina.pagina}>
        <p className={estilos.erro} role="alert">
          {situacao.mensagem}
        </p>
      </main>
    )
  }
  return <Detalhe musica={situacao.musica} letra={situacao.letra} origemLetra={situacao.origemLetra} />
}

function Detalhe({ musica, letra, origemLetra }: { musica: MusicaDetalhe; letra: string | null; origemLetra: LetraOrigem | null }) {
  const { usuario } = useAuth()
  const { atual, estado, tocar, alternar } = usePlayer()
  const [capaFalhou, setCapaFalhou] = useState(false)
  const [dialogo, setDialogo] = useState(false)

  const capa = urlCapa(musica)
  const ehAtual = atual?.id === musica.id
  const tocando = ehAtual && estado === 'tocando'

  function aoTocar() {
    if (ehAtual) alternar()
    else {
      const resumo = comoResumo(musica)
      tocar(resumo, [resumo])
    }
  }

  return (
    <main className={estilosPagina.pagina}>
      <div className={estilos.topo}>
        <div className={estilos.capaCaixa}>
          {capa && !capaFalhou ? (
            <img
              className={estilos.capa}
              src={capa}
              alt={`Capa de ${musica.titulo}`}
              width={360}
              height={360}
              onError={() => setCapaFalhou(true)}
            />
          ) : (
            <span className={estilos.iniciais} aria-hidden="true">
              {iniciais(musica.titulo)}
            </span>
          )}
        </div>

        <div className={estilos.info}>
          <h1 className={estilos.titulo}>{musica.titulo}</h1>
          <p className={estilos.artista}>{musica.artista}</p>
          {musica.duracaoSegundos !== null && (
            <p className={`${estilos.meta} numeros`}>{formatarDuracao(musica.duracaoSegundos)}</p>
          )}

          <div className={estilos.acoes}>
            <button type="button" className={estilos.primario} onClick={aoTocar}>
              {tocando ? (
                <Pause size={20} fill="currentColor" aria-hidden="true" />
              ) : (
                <Play size={20} fill="currentColor" aria-hidden="true" />
              )}
              {tocando ? 'Pausar' : 'Tocar'}
            </button>
            {musica.favorita !== null && <BotaoFavorito musicaId={musica.id} favorita={musica.favorita} titulo={musica.titulo} />}
            {usuario ? (
              <button type="button" className={estilos.secundario} onClick={() => setDialogo(true)}>
                <ListPlus size={20} aria-hidden="true" />
                Adicionar à playlist
              </button>
            ) : (
              <Link to={`/entrar?voltar=/musica/${musica.id}`} className={estilos.secundario}>
                <ListPlus size={20} aria-hidden="true" />
                Adicionar à playlist
              </Link>
            )}
            {musica.souPublicador && (
              <Link to={`/musica/${musica.id}/editar`} className={estilos.secundario}>
                <Pencil size={20} aria-hidden="true" />
                Editar
              </Link>
            )}
          </div>

          <Credito musica={musica} />
        </div>
      </div>

      <section className={estilos.letraSecao} aria-labelledby="titulo-letra">
        <h2 id="titulo-letra" className={estilos.tituloSecao}>
          Letra
        </h2>
        {letra ? <p className={estilos.letra}>{letra}</p> : <p className={estilos.semLetra}>{SEM_LETRA}</p>}
        <FonteLetra origem={origemLetra} />
      </section>

      {usuario && <DialogoAdicionarPlaylist musicaId={musica.id} aberto={dialogo} aoFechar={() => setDialogo(false)} />}
    </main>
  )
}

function Credito({ musica }: { musica: MusicaDetalhe }) {
  if (musica.origem === 'JAMENDO') {
    return (
      <p className={estilos.credito}>
        Música de {musica.artista} no Jamendo
        {musica.licencaNome ? (
          <>
            , licença{' '}
            {musica.licencaUrl ? (
              <a href={musica.licencaUrl} target="_blank" rel="noopener noreferrer" className={estilos.linkLicenca}>
                {musica.licencaNome}
              </a>
            ) : (
              musica.licencaNome
            )}
          </>
        ) : (
          musica.licencaUrl && (
            <>
              ,{' '}
              <a href={musica.licencaUrl} target="_blank" rel="noopener noreferrer" className={estilos.linkLicenca}>
                licença
              </a>
            </>
          )
        )}
      </p>
    )
  }
  if (musica.publicador) {
    return (
      <p className={estilos.credito}>
        Publicada por {musica.publicador.nomeExibicao} (@{musica.publicador.username})
      </p>
    )
  }
  return null
}
