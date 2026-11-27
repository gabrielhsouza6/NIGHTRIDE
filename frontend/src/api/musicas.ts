import { requisitar } from './cliente'
import type {
  BuscaResponse,
  Genero,
  LetraResponse,
  MusicaDetalhe,
  MusicaResumo,
  OpcaoResponse,
  OrdemBusca,
  Pagina,
} from './tipos'

/** Endereço do áudio (público, aceita Range). O <audio> chama direto, sem passar por requisitar. */
export function urlAudio(id: number): string {
  return `/api/musicas/${id}/audio`
}

/** capaUrl já vem do backend como caminho do app (ex.: /api/musicas/7/capa) ou nulo. */
export function urlCapa(musica: { capaUrl: string | null }): string | null {
  return musica.capaUrl
}

/** Registra uma reprodução (exige sessão). O backend responde 201 com o id da reprodução. */
export async function registrarReproducao(id: number): Promise<number> {
  const r = await requisitar<{ id: number }>(`/musicas/${id}/reproducoes`, { metodo: 'POST' })
  return r.id
}

/** Marca a reprodução como escuta completa (90% realmente ouvidos). O backend responde 204. */
export async function marcarEscutaCompleta(reproducaoId: number): Promise<void> {
  await requisitar<void>(`/reproducoes/${reproducaoId}/completa`, { metodo: 'PUT' })
}

export type ParametrosBusca = {
  q: string
  genero?: Genero
  /** Sem ordem, o servidor usa MAIS_TOCADAS. */
  ordem?: OrdemBusca
  /** De onde continuar em cada fonte: os `proximoLocal`/`proximoJamendo` da resposta anterior. */
  local?: number
  jamendo?: number
}

/** Busca numa lista só (publicadas aqui e Jamendo intercaladas). Parâmetros vazios ficam fora da consulta. */
export function buscarMusicas(p: ParametrosBusca): Promise<BuscaResponse> {
  const params = new URLSearchParams()
  if (p.q) params.set('q', p.q)
  if (p.genero) params.set('genero', p.genero)
  if (p.ordem) params.set('ordem', p.ordem)
  if (p.local) params.set('local', String(p.local))
  if (p.jamendo) params.set('jamendo', String(p.jamendo))
  const consulta = params.toString()
  return requisitar<BuscaResponse>(`/musicas/busca${consulta ? `?${consulta}` : ''}`)
}

/** Últimas músicas ouvidas pelo usuário, uma por música, da mais nova para a mais antiga. */
export function historico(page = 0): Promise<Pagina<MusicaResumo>> {
  return requisitar<Pagina<MusicaResumo>>(`/historico?page=${page}`)
}

export function listarGeneros(): Promise<OpcaoResponse[]> {
  return requisitar<OpcaoResponse[]>('/generos')
}

export function obterMusica(id: number): Promise<MusicaDetalhe> {
  return requisitar<MusicaDetalhe>(`/musicas/${id}`, { publico: true })
}

/** Responde 200 com letra e origem nulas quando a música não tem letra; 404 só se a música não existe. */
export function obterLetra(id: number): Promise<LetraResponse> {
  return requisitar<LetraResponse>(`/musicas/${id}/letra`, { publico: true })
}

export type DadosMusica = {
  titulo: string
  artista?: string
  genero: Genero
  letra?: string
  /** A letra com o tempo de cada palavra (LRC estendido); sem ela, a letra vai sem tempo. */
  letraSincronizada?: string
  permiteDownload: boolean
  duracaoSegundos: number
  removerCapa: boolean
}

function montarFormulario(dados: DadosMusica, audio?: File, capa?: File): FormData {
  const form = new FormData()
  form.append('dados', new Blob([JSON.stringify(dados)], { type: 'application/json' }))
  if (audio) form.append('audio', audio)
  if (capa) form.append('capa', capa)
  return form
}

/** Publica uma música (multipart: dados + audio + capa opcional). Responde 201 com o detalhe. */
export function publicarMusica(dados: DadosMusica, audio: File, capa?: File): Promise<MusicaDetalhe> {
  return requisitar<MusicaDetalhe>('/musicas', { metodo: 'POST', formData: montarFormulario(dados, audio, capa) })
}

/** Edita uma música do próprio usuário; áudio e capa só vão se forem trocados. */
export function editarMusica(id: number, dados: DadosMusica, audio?: File, capa?: File): Promise<MusicaDetalhe> {
  return requisitar<MusicaDetalhe>(`/musicas/${id}`, { metodo: 'PUT', formData: montarFormulario(dados, audio, capa) })
}

export async function apagarMusica(id: number): Promise<void> {
  await requisitar<void>(`/musicas/${id}`, { metodo: 'DELETE' })
}
