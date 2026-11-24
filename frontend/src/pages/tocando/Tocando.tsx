import { ArrowLeft, Fullscreen, Minimize } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { obterLetra } from '../../api/musicas'
import { useAuth } from '../../auth/AuthContext'
import type { LetraOrigem, PlaylistItemResponse } from '../../api/tipos'
import LinhaParadas from '../../components/LinhaParadas'
import { useTituloPagina } from '../../components/tituloPagina'
import { pedirTelaCheia, sairDaTelaCheia } from '../../cena/telaCheia'
import { usePlayer } from '../../player/PlayerContext'
import { movimentoReduzido } from '../../player/ritmo'
import { lerLrc, versoNaPosicao, type Verso } from './lrc'
import estilos from './Tocando.module.css'
import TrocarPlaylist from './TrocarPlaylist'

const PROXIMAS = 3
const SEM_LETRA = 'Letra indisponível para esta música.'

type EstadoLetra =
  | { id: number; situacao: 'erro' }
  | { id: number; situacao: 'ok'; letra: string | null; sincronizada: string | null; origem: LetraOrigem | null }

/** Letra da música atual; null enquanto a resposta dela não chega (resposta de música anterior não conta). */
function useLetra(id: number | null): EstadoLetra | null {
  const [estado, setEstado] = useState<EstadoLetra | null>(null)
  useEffect(() => {
    if (id === null) return
    let ativo = true
    obterLetra(id)
      .then((r) => ativo && setEstado({ id, situacao: 'ok', letra: r.letra, sincronizada: r.sincronizada ?? null, origem: r.origem }))
      .catch(() => ativo && setEstado({ id, situacao: 'erro' }))
    return () => {
      ativo = false
    }
  }, [id])
  return estado && estado.id === id ? estado : null
}

/**
 * Letra com tempos: o verso sendo cantado fica em âmbar (é o que está tocando) e a caixa rola sozinha para
 * mantê-lo à vista, um pouco acima do meio. Só a caixa rola, nunca a página.
 */
function LetraCantada({ versos, posicao }: { versos: Verso[]; posicao: number }) {
  const atual = versoNaPosicao(versos, posicao)
  const caixa = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const lista = caixa.current
    const verso = lista?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!lista || !verso || typeof lista.scrollTo !== 'function') return
    lista.scrollTo({
      top: verso.offsetTop - lista.clientHeight * 0.35,
      behavior: movimentoReduzido() ? 'auto' : 'smooth',
    })
  }, [atual])

  return (
    <ol ref={caixa} className={estilos.versos}>
      {versos.map((v, i) => (
        <li
          key={`${v.tempo}-${i}`}
          className={i === atual ? `${estilos.verso} ${estilos.versoAtual}` : i < atual ? `${estilos.verso} ${estilos.versoPassado}` : estilos.verso}
          aria-current={i === atual && v.texto ? 'true' : undefined}
        >
          {v.texto || <span className={estilos.pausa} aria-hidden="true" />}
        </li>
      ))}
    </ol>
  )
}

function FonteLetra({ origem }: { origem: LetraOrigem | null }) {
  if (origem === 'LRCLIB') return <p className={estilos.fim}>Letra do LRCLIB, base aberta de letras.</p>
  if (origem === 'JAMENDO') return <p className={estilos.fim}>Letra enviada pelo artista ao Jamendo.</p>
  return null
}

function useTelaCheia(): boolean {
  const [cheia, setCheia] = useState(() => Boolean(document.fullscreenElement))
  useEffect(() => {
    const aoMudar = () => setCheia(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', aoMudar)
    return () => document.removeEventListener('fullscreenchange', aoMudar)
  }, [])
  return cheia
}

/**
 * Tocando agora: o passageiro só olha pela janela (desenhada pelo Layout, à esquerda).
 * Aqui fica a coluna ao lado: letra, as próximas paradas da fila e a troca de playlist. Esc ou "Voltar" levanta do banco.
 */
export default function Tocando() {
  const { atual, fila, posicao, irPara, alternar, procurandoSugestoes } = usePlayer()
  const navegar = useNavigate()
  const { usuario } = useAuth()
  const letra = useLetra(atual?.id ?? null)
  const sincronizada = letra?.situacao === 'ok' ? letra.sincronizada : null
  const versos = useMemo(() => (sincronizada ? lerLrc(sincronizada) : []), [sincronizada])
  const telaCheia = useTelaCheia()
  const podeTelaCheia = document.fullscreenEnabled === true
  useTituloPagina(atual ? atual.titulo : 'Tocando agora')

  function voltar() {
    sairDaTelaCheia()
    // Volta para a tela de onde veio; aberta direto pelo endereço, volta para o banco (Início).
    const indice = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (indice > 0) navegar(-1)
    else navegar('/', { viewTransition: true })
  }

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      // Em tela cheia o navegador usa o Esc para sair dela; fora dela, Esc levanta do banco.
      if (e.key !== 'Escape' || e.defaultPrevented || document.fullscreenElement) return
      voltar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  })

  // Saindo da janela por qualquer caminho, a tela cheia não fica presa.
  useEffect(() => sairDaTelaCheia, [])

  if (!atual || !fila) return <Navigate to="/" replace />

  // A parada atual e as próximas, no formato da linha de paradas. itemId = índice na fila.
  const paradas: PlaylistItemResponse[] = fila.itens
    .slice(fila.indice, fila.indice + 1 + PROXIMAS)
    .map((musica, i) => ({ itemId: fila.indice + i, posicao: fila.indice + i, musica }))
  const ultima = fila.indice === fila.itens.length - 1
  const inicioSugestoes = fila.sugeridasDesde
  // Diz de onde vêm as próximas paradas: a fila do ouvinte, as sugestões, a espera por elas ou o fim.
  const sobreSugestoes = procurandoSugestoes
    ? 'Procurando músicas parecidas com o que você ouviu para continuar.'
    : ultima
      ? 'Fim da linha: esta é a última música da fila.'
      : inicioSugestoes === undefined
        ? ''
        : fila.indice >= inicioSugestoes
          ? 'Tocando sugestões escolhidas pelo que você ouviu.'
          : `Depois de “${fila.itens[inicioSugestoes - 1].titulo}”, a fila segue com sugestões pelo que você ouviu.`

  return (
    <main className={estilos.coluna}>
      <h1 className={estilos.oculto}>Tocando agora: {atual.titulo}</h1>

      <div className={estilos.topo}>
        <button type="button" className={estilos.secundario} onClick={voltar}>
          <ArrowLeft size={20} aria-hidden="true" />
          Voltar
        </button>
        {podeTelaCheia && (
          <button type="button" className={estilos.secundario} onClick={telaCheia ? sairDaTelaCheia : pedirTelaCheia}>
            {telaCheia ? <Minimize size={20} aria-hidden="true" /> : <Fullscreen size={20} aria-hidden="true" />}
            {telaCheia ? 'Sair da tela cheia' : 'Tela cheia'}
          </button>
        )}
      </div>

      <section className={estilos.cartao} aria-labelledby="titulo-letra">
        <h2 id="titulo-letra" className={estilos.tituloSecao}>
          Letra
        </h2>
        {letra === null ? (
          <p className={estilos.aviso} role="status">
            Carregando a letra…
          </p>
        ) : letra.situacao === 'erro' ? (
          <p className={estilos.aviso} role="alert">
            Não foi possível carregar a letra agora.
          </p>
        ) : versos.length > 0 ? (
          <LetraCantada key={atual.id} versos={versos} posicao={posicao} />
        ) : letra.letra ? (
          <p key={atual.id} className={estilos.letra}>
            {letra.letra}
          </p>
        ) : (
          <p className={estilos.aviso}>{SEM_LETRA}</p>
        )}
        {letra?.situacao === 'ok' && letra.letra && <FonteLetra origem={letra.origem} />}
      </section>

      <section className={estilos.cartao} aria-labelledby="titulo-paradas">
        <h2 id="titulo-paradas" className={estilos.tituloSecao}>
          Próximas paradas
        </h2>
        <LinhaParadas
          itens={paradas}
          atualId={atual.id}
          editavel={false}
          aoTocar={(item) => (item.itemId === fila.indice ? alternar() : irPara(item.itemId))}
        />
        <p className={estilos.fim} role="status">
          {sobreSugestoes}
        </p>
      </section>

      {usuario && <TrocarPlaylist />}
    </main>
  )
}
