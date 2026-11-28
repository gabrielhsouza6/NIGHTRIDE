// Espelho dos records de backend/.../dto (ciclo 1). Instant vira string ISO-8601.

export type Genero =
  | 'POP' | 'ROCK' | 'ELETRONICA' | 'HIPHOP' | 'JAZZ' | 'CLASSICA' | 'FOLK'
  | 'METAL' | 'REGGAE' | 'BLUES' | 'SOUL' | 'LATINA' | 'AMBIENTE'
  | 'TRILHA_SONORA' | 'OUTRO'

export type Origem = 'PUBLICADA' | 'JAMENDO'

export type Instrumento =
  | 'VIOLAO' | 'GUITARRA' | 'BAIXO' | 'TECLADO' | 'PIANO' | 'BATERIA'
  | 'VOZ' | 'UKULELE' | 'CAVAQUINHO' | 'SAXOFONE' | 'FLAUTA' | 'VIOLINO'

export type LetraOrigem = 'PUBLICADOR' | 'LRCLIB' | 'JAMENDO' | 'TRANSCRICAO'

export interface UsuarioResponse {
  id: number
  username: string
  nomeExibicao: string
  instrumentoPrincipal: Instrumento | null
}

export interface LoginResponse {
  token: string
  expiraEm: string
  usuario: UsuarioResponse
}

export interface MusicaResumo {
  id: number
  titulo: string
  artista: string
  genero: Genero
  duracaoSegundos: number | null
  capaUrl: string | null
  origem: Origem
  favorita: boolean | null
}

export interface Pagina<T> {
  conteudo: T[]
  pagina: number
  totalPaginas: number
  totalItens: number
}

export type OrdemBusca = 'MAIS_TOCADAS' | 'RELEVANCIA' | 'NOME' | 'RECENTES'

/** Uma lista só (publicadas e Jamendo intercaladas). Os dois "proximo" voltam no "Mostrar mais". */
/** Sugestões para continuar a fila. `externoIndisponivel`: o Jamendo não respondeu, vieram só músicas do acervo. */
export interface RecomendacaoResponse {
  musicas: MusicaResumo[]
  externoIndisponivel: boolean
}

export interface BuscaResponse {
  itens: MusicaResumo[]
  proximoLocal: number
  proximoJamendo: number
  temMais: boolean
  externoIndisponivel: boolean
}

export interface OpcaoResponse {
  valor: string
  rotulo: string
}

export interface PublicadorResumo {
  username: string
  nomeExibicao: string
}

export interface MusicaDetalhe {
  id: number
  titulo: string
  artista: string
  genero: Genero
  duracaoSegundos: number | null
  capaUrl: string | null
  origem: Origem
  favorita: boolean | null
  publicador: PublicadorResumo | null
  licencaUrl: string | null
  licencaNome: string | null
  permiteDownload: boolean
  podeBaixar: boolean
  temCapa: boolean
  temVideo: boolean
  temLetra: boolean | null
  souPublicador: boolean
}

export interface LetraResponse {
  letra: string | null
  origem: LetraOrigem | null
  /** A mesma letra com tempos (formato LRC), quando a fonte tem: destaca o verso cantado no "tocando agora". */
  sincronizada: string | null
}

export interface PlaylistResumo {
  id: number
  nome: string
  publica: boolean
  donoUsername: string
  totalMusicas: number
}

export interface PlaylistItemResponse {
  itemId: number
  posicao: number
  musica: MusicaResumo
}

export interface PlaylistDetalhe {
  id: number
  nome: string
  descricao: string | null
  publica: boolean
  dono: PublicadorResumo
  souDono: boolean
  /** null para o dono: não favorita a própria playlist. */
  favorita: boolean | null
  itens: PlaylistItemResponse[]
}

export interface ErroResponse {
  status: number
  erro: string
  mensagem: string
  campos: Record<string, string> | null
}

export interface ReproducoesDia {
  /** Data ISO (AAAA-MM-DD). */
  data: string
  total: number
}

export interface PainelMusica {
  id: number
  titulo: string
  noPainel: boolean
  reproducoes: number
  minutosOuvidos: number
  favoritos: number
  emPlaylists: number
  publicadaEm: string
}

export interface PainelResponse {
  totalReproducoes: number
  minutosOuvidos: number
  totalFavoritos: number
  totalEmPlaylists: number
  /** Os últimos 30 dias, do mais antigo ao mais recente. */
  reproducoesPorDia: ReproducoesDia[]
  musicas: PainelMusica[]
}

export type EstadoAnalise = 'NA_FILA' | 'OUVINDO' | 'PRONTA' | 'ERRO'

export interface PalavraAnalise {
  texto: string
  inicio: number
  fim: number
}

/** Estado de uma análise de áudio pelo modelo. `palavras` é cumulativa: traz tudo o que já foi ouvido. */
export interface AnaliseResponse {
  estado: EstadoAnalise
  posicaoNaFila: number
  /** De 0 a 1. */
  progresso: number
  segundosOuvidos: number
  duracao: number
  palavras: PalavraAnalise[]
  idioma: string | null
  mensagemErro: string | null
}
