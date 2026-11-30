import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { obterLetra, urlCapa } from '../../api/musicas'
import { useAuth } from '../../auth/AuthContext'
import type { LetraOrigem, MusicaResumo } from '../../api/tipos'
import { BotoesPlayer, ProgressoPlayer } from '../../components/ControlesPlayer'
import { iniciais } from '../../components/iniciais'
import { useTituloPagina } from '../../components/tituloPagina'
import { sairDaTelaCheia } from '../../cena/telaCheia'
import { usePlayer } from '../../player/PlayerContext'
import AbasJanela, { type IdAba } from './AbasJanela'
import LetraCantada from './LetraCantada'
import { lerLrc } from './lrc'
import ParadasJanela from './ParadasJanela'
import estilos from './Tocando.module.css'
import TrocarPlaylist from './TrocarPlaylist'

/** Acima disso o título é "longo": o teto de tamanho dele é menor, para quebrar em poucas linhas sem cortar nada. */
const TITULO_LONGO = 28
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

function FonteLetra({ origem }: { origem: LetraOrigem | null }) {
  if (origem === 'LRCLIB') return <p className={estilos.fim}>Letra do LRCLIB, base aberta de letras.</p>
  if (origem === 'JAMENDO') return <p className={estilos.fim}>Letra enviada pelo artista ao Jamendo.</p>
  if (origem === 'TRANSCRICAO') return <p className={estilos.fim}>Letra reconhecida automaticamente a partir do áudio; pode ter erros.</p>
  return null
}

/** A capa da música; sem imagem (ou se ela falhar), um quadrado com as iniciais, como no cartão da música. */
function Capa({ musica }: { musica: MusicaResumo }) {
  const url = urlCapa(musica)
  const [falhou, setFalhou] = useState(false)
  if (!url || falhou) {
    return (
      <span className={estilos.capa} aria-hidden="true">
        <span className={estilos.iniciais}>{iniciais(musica.titulo)}</span>
      </span>
    )
  }
  return <img className={estilos.capa} src={url} alt="" width={320} height={320} onError={() => setFalhou(true)} />
}

/**
 * Tocando agora: a cidade passa na janela inteira (desenhada pelo Layout, ao fundo) e este palco fica por cima.
 * À esquerda a música; à direita as abas Letra, Paradas e Playlists; embaixo os controles. Esc ou "Voltar" levanta do banco.
 */
export default function Tocando() {
  const { atual, fila, posicao, estado: estadoPlayer, irPara, alternar, procurandoSugestoes } = usePlayer()
  const navegar = useNavigate()
  const { usuario } = useAuth()
  const letra = useLetra(atual?.id ?? null)
  const sincronizada = letra?.situacao === 'ok' ? letra.sincronizada : null
  const versos = useMemo(() => (sincronizada ? lerLrc(sincronizada) : []), [sincronizada])
  const [aba, setAba] = useState<IdAba>('letra')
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

  // Sem conta não há playlists: a aba some e, se estava aberta, volta para a letra.
  const abas: { id: IdAba; rotulo: string }[] = [
    { id: 'letra', rotulo: 'Letra' },
    { id: 'paradas', rotulo: 'Paradas' },
    ...(usuario ? [{ id: 'playlists' as const, rotulo: 'Playlists' }] : []),
  ]
  const abaAtiva: IdAba = abas.some((a) => a.id === aba) ? aba : 'letra'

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
    <main className={estilos.palco}>
      <h1 className={estilos.oculto}>Tocando agora: {atual.titulo}</h1>

      <div className={estilos.topo}>
        <button type="button" className={estilos.voltar} onClick={voltar} aria-label="Voltar">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
      </div>

      <section className={estilos.musica} aria-label="Música tocando">
        <Capa key={`capa-${atual.id}`} musica={atual} />
        <div key={`nomes-${atual.id}`} className={estilos.nomes}>
          <p className={estilos.titulo} data-longo={atual.titulo.length > TITULO_LONGO ? 'true' : undefined}>
            {atual.titulo}
          </p>
          <p className={estilos.artista}>{atual.artista}</p>
        </div>
      </section>

      <div className={estilos.lado}>
        <AbasJanela abas={abas} ativa={abaAtiva} aoTrocar={setAba} />
        <section
          key={abaAtiva}
          role="tabpanel"
          tabIndex={0}
          id={`painel-${abaAtiva}`}
          aria-labelledby={`aba-${abaAtiva}`}
          className={abaAtiva === 'letra' && letra?.situacao === 'ok' && versos.length > 0 ? `${estilos.painel} ${estilos.painelVersos}` : estilos.painel}
        >
          {abaAtiva === 'letra' && (
            <>
              {letra === null ? (
                <p className={estilos.aviso} role="status">
                  Carregando a letra…
                </p>
              ) : letra.situacao === 'erro' ? (
                <p className={estilos.aviso} role="alert">
                  Não foi possível carregar a letra agora.
                </p>
              ) : versos.length > 0 ? (
                <LetraCantada key={atual.id} versos={versos} posicao={posicao} tocando={estadoPlayer === 'tocando'} />
              ) : letra.letra ? (
                <p key={atual.id} className={estilos.letra}>
                  {letra.letra}
                </p>
              ) : (
                <p className={estilos.aviso}>{SEM_LETRA}</p>
              )}
              {letra?.situacao === 'ok' && letra.letra && <FonteLetra origem={letra.origem} />}
            </>
          )}
          {abaAtiva === 'paradas' && (
            <div className={estilos.bloco}>
              <p className={estilos.fim}>
                Fila {fila.indice + 1} de {fila.itens.length}
              </p>
              <ParadasJanela
                musicas={fila.itens}
                indice={fila.indice}
                tocando={estadoPlayer === 'tocando' || estadoPlayer === 'carregando'}
                aoIrPara={irPara}
                aoAlternar={alternar}
              />
              <p className={estilos.fim} role="status">
                {sobreSugestoes}
              </p>
            </div>
          )}
          {abaAtiva === 'playlists' && <TrocarPlaylist />}
        </section>
      </div>

      <div className={estilos.controles} role="group" aria-label="Player">
        <BotoesPlayer tamanho="grande" />
        <ProgressoPlayer variante="completa" className={estilos.progresso} />
      </div>
    </main>
  )
}
