import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MusicaResumo } from '../../api/tipos'
import { PlayerProvider, usePlayer } from '../../player/PlayerContext'
import { useAtalhoEspaco } from '../../player/useAtalhoEspaco'
import Tocando from './Tocando'

const obterLetra = vi.fn()
vi.mock('../../api/musicas', () => ({
  obterLetra: (id: number) => obterLetra(id),
  urlAudio: (id: number) => `/api/musicas/${id}/audio`,
  urlCapa: () => null,
  registrarReproducao: () => Promise.resolve(1),
}))
vi.mock('../../api/sessao', () => ({ lerSessao: () => null }))
let usuario: { id: number; username: string } | null = null
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ usuario }) }))
const minhasPlaylists = vi.fn()
const playlistsFavoritas = vi.fn()
const obterPlaylist = vi.fn()
vi.mock('../../api/playlists', () => ({
  minhasPlaylists: () => minhasPlaylists(),
  playlistsFavoritas: () => playlistsFavoritas(),
  obterPlaylist: (id: number) => obterPlaylist(id),
}))

function musica(id: number): MusicaResumo {
  return { id, titulo: `Música ${id}`, artista: 'Artista', genero: 'POP', duracaoSegundos: 200, capaUrl: null, origem: 'PUBLICADA', favorita: null }
}

let player: ReturnType<typeof usePlayer>
function Espiao() {
  player = usePlayer()
  return null
}

/** O que a Janela monta no tocando agora: o atalho de espaço. Aqui, sem o canvas da paisagem. */
function AtalhoEspaco() {
  const { alternar } = usePlayer()
  useAtalhoEspaco(true, alternar)
  return null
}

function Banco() {
  return (
    <>
      <h1>Seu banco</h1>
      <Link to="/tocando">Olhar pela janela</Link>
    </>
  )
}

function montar(caminho = '/tocando') {
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <PlayerProvider>
        <Espiao />
        <AtalhoEspaco />
        <Routes>
          <Route path="/" element={<Banco />} />
          <Route path="/tocando" element={<Tocando />} />
        </Routes>
      </PlayerProvider>
    </MemoryRouter>,
  )
}

describe('Tocando', () => {
  beforeEach(() => {
    obterLetra.mockReset()
    minhasPlaylists.mockReset()
    playlistsFavoritas.mockReset().mockResolvedValue([])
    obterPlaylist.mockReset()
    usuario = null
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sem música tocando, volta para o banco', () => {
    montar()
    expect(screen.getByRole('heading', { name: 'Seu banco' })).toBeInTheDocument()
  })

  it('abre na aba Letra e troca de aba pelo clique e pelas setas', async () => {
    obterLetra.mockResolvedValue({ letra: 'lá lá', origem: null })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    const letra = await screen.findByRole('tab', { name: 'Letra' })
    expect(letra).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'Letra' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Paradas' }))
    expect(screen.getByRole('tabpanel', { name: 'Paradas' })).toBeInTheDocument()
    expect(screen.queryByRole('tabpanel', { name: 'Letra' })).not.toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Letra' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: 'Letra' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Paradas' })).toHaveFocus() // sem conta: duas abas
    await userEvent.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Letra' })).toHaveFocus()
  })

  it('só a aba ativa entra na ordem do Tab', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    expect(await screen.findByRole('tab', { name: 'Letra' })).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('tab', { name: 'Paradas' })).toHaveAttribute('tabindex', '-1')
  })

  it('espaço sobre uma aba não toca nem pausa a música, mas fora de um controle sim', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    const aba = await screen.findByRole('tab', { name: 'Letra' })
    const antes = player.estado

    aba.focus()
    await userEvent.keyboard(' ')
    expect(player.estado).toBe(antes)

    aba.blur()
    expect(document.body).toHaveFocus()
    await userEvent.keyboard(' ')
    expect(player.estado).not.toBe(antes)
  })

  it('sem conta só há as abas Letra e Paradas', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    const abas = await screen.findAllByRole('tab')
    expect(abas.map((a) => a.textContent)).toEqual(['Letra', 'Paradas'])
  })

  it('com conta há também a aba Playlists, depois de Paradas', async () => {
    usuario = { id: 1, username: 'ana' }
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    minhasPlaylists.mockResolvedValue([])
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    const abas = await screen.findAllByRole('tab')
    expect(abas.map((a) => a.textContent)).toEqual(['Letra', 'Paradas', 'Playlists'])
  })

  it('a aba Paradas mostra a posição na fila e continua escolhida ao trocar de música', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    const lista = [1, 2, 3].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'Paradas' }))
    expect(screen.getByText('Fila 1 de 3')).toBeInTheDocument()
    act(() => player.proxima())
    expect(screen.getByRole('tab', { name: 'Paradas' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Fila 2 de 3')).toBeInTheDocument()
  })

  it('Voltar é só um ícone, sem texto visível, e não há botão de tela cheia', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    const voltar = await screen.findByRole('button', { name: 'Voltar' })
    expect(voltar).toHaveTextContent('')
    expect(screen.queryByRole('button', { name: /tela cheia/i })).not.toBeInTheDocument()
  })

  it('a aba Paradas não tem o título "Próximas paradas" e mantém a posição na fila', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    const lista = [1, 2, 3].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'Paradas' }))
    expect(screen.getByText('Fila 1 de 3')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Próximas paradas' })).not.toBeInTheDocument()
  })

  it('a aba Playlists não tem o título "Trocar de playlist" e mantém os grupos', async () => {
    usuario = { id: 1, username: 'ana' }
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    minhasPlaylists.mockResolvedValue([{ id: 7, nome: 'Estrada', publica: false, donoUsername: 'ana', totalMusicas: 2 }])
    montar('/')
    act(() => player.tocar(musica(1), [musica(1)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'Playlists' }))
    const painel = await screen.findByRole('tabpanel', { name: 'Playlists' })
    await within(painel).findByRole('list', { name: 'Suas playlists' })
    expect(screen.queryByRole('heading', { name: 'Trocar de playlist' })).not.toBeInTheDocument()
    expect(within(painel).queryByText('Toca do começo, sem sair da janela')).not.toBeInTheDocument()
  })

  it('mostra capa, título e artista da música e os controles na janela', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    expect(await screen.findByRole('heading', { name: 'Tocando agora: Música 1' })).toBeInTheDocument()
    expect(screen.getByText('Música 1', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText('Artista', { selector: 'p' })).toBeInTheDocument()
    const controles = screen.getByRole('group', { name: 'Player' })
    expect(within(controles).getByRole('button', { name: /Pausar|Tocar/ })).toBeInTheDocument()
  })

  it('ao trocar de música o bloco da música tem uma só capa e só os nomes da nova', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await screen.findByRole('heading', { name: 'Tocando agora: Música 1' })
    act(() => player.proxima())
    const bloco = screen.getByRole('region', { name: 'Música tocando' })
    expect(bloco.children).toHaveLength(2)
    expect(within(bloco).getByText('Música 2')).toBeInTheDocument()
    expect(within(bloco).queryByText('Música 1')).not.toBeInTheDocument()
    const chaveRepetida = erro.mock.calls.some((chamada) => String(chamada[0]).includes('same key'))
    expect(chaveRepetida).toBe(false)
    erro.mockRestore()
  })

  it('mostra a letra e, na aba Paradas, as próximas paradas com a atual marcada', async () => {
    obterLetra.mockResolvedValue({ letra: 'A maré subiu sem avisar', origem: 'PUBLICADOR' })
    montar('/')
    const lista = [1, 2, 3, 4, 5].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    expect(await screen.findByText('A maré subiu sem avisar')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Paradas' }))
    const paradas = screen.getByRole('tabpanel', { name: 'Paradas' })
    const itens = within(paradas).getAllByRole('listitem')
    expect(itens).toHaveLength(5)
    expect(within(itens[0]).getByRole('button')).toHaveAttribute('aria-current', 'true')
  })

  it('a aba Paradas mostra a parada anterior, a atual e até quatro seguintes', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    const lista = [1, 2, 3, 4, 5, 6, 7, 8].map(musica)
    act(() => player.tocar(lista[2], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'Paradas' }))
    const paradas = screen.getByRole('tabpanel', { name: 'Paradas' })
    const itens = within(paradas).getAllByRole('listitem')
    expect(itens).toHaveLength(6)
    expect(within(itens[0]).getByText('Música 2')).toBeInTheDocument()
    expect(within(itens[1]).getByRole('button')).toHaveAttribute('aria-current', 'true')
    expect(within(itens[5]).getByText('Música 7')).toBeInTheDocument()
    expect(within(paradas).queryByText('Música 1')).not.toBeInTheDocument()
    expect(within(paradas).queryByText('Música 8')).not.toBeInTheDocument()
  })

  it('a parada atual diz que está tocando e clicar nela pausa e depois toca de novo', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    const lista = [1, 2, 3].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'Paradas' }))
    const paradas = screen.getByRole('tabpanel', { name: 'Paradas' })
    const atual = within(paradas).getByRole('button', { name: 'Pausar Música 1' })
    expect(atual).toHaveAttribute('aria-current', 'true')
    expect(atual).toHaveTextContent('Artista · tocando')
    expect(within(paradas).getByRole('button', { name: 'Tocar Música 2' })).not.toHaveAttribute('aria-current')

    await userEvent.click(atual)
    expect(player.estado).toBe('pausado')
    const pausada = within(paradas).getByRole('button', { name: 'Tocar Música 1' })
    expect(pausada).toHaveTextContent('Artista · pausada')
    expect(player.atual?.id).toBe(1)
  })

  it('letra com tempos destaca o verso da posição atual e credita a fonte', async () => {
    obterLetra.mockResolvedValue({
      letra: 'um\ndois',
      origem: 'LRCLIB',
      sincronizada: '[00:00.00] um\n[00:30.00] dois',
    })
    montar('/')
    const lista = [1, 2].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    const letra = screen.getByRole('tabpanel', { name: 'Letra' })
    expect((await within(letra).findByText('um')).closest('li')).toHaveAttribute('aria-current', 'true')
    expect(within(letra).getByText('dois').closest('li')).not.toHaveAttribute('aria-current')

    const audio = document.querySelector('audio') as HTMLAudioElement
    Object.defineProperty(audio, 'currentTime', { configurable: true, value: 31 })
    act(() => {
      audio.dispatchEvent(new Event('timeupdate'))
    })
    expect(within(letra).getByText('dois').closest('li')).toHaveAttribute('aria-current', 'true')
    expect(within(letra).getByText('Letra do LRCLIB, base aberta de letras.')).toBeInTheDocument()
  })

  it('a letra sem tempos fica no painel da aba Letra, que é quem rola', async () => {
    obterLetra.mockResolvedValue({ letra: 'um\ndois\ntrês', origem: 'LRCLIB' })
    montar('/')
    const lista = [1, 2].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    const painel = screen.getByRole('tabpanel', { name: 'Letra' })
    const texto = await within(painel).findByText((_, el) => el?.tagName === 'P' && el.textContent === 'um\ndois\ntrês')
    expect(texto.className).toMatch(/letra/)
    expect(painel.className).not.toMatch(/painelVersos/)
    expect(within(painel).getByText('Letra do LRCLIB, base aberta de letras.')).toBeInTheDocument()
  })

  it('a letra com tempos tira a rolagem do painel: quem rola é a lista de versos', async () => {
    obterLetra.mockResolvedValue({ letra: 'um\ndois', origem: 'LRCLIB', sincronizada: '[00:00.00] um\n[00:30.00] dois' })
    montar('/')
    const lista = [1, 2].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    const painel = screen.getByRole('tabpanel', { name: 'Letra' })
    await within(painel).findByText('um')
    expect(painel.className).toMatch(/painelVersos/)
    expect(painel.querySelector('ol')?.className).toMatch(/versos/)
  })

  it('letra reconhecida do áudio avisa que pode ter erros', async () => {
    obterLetra.mockResolvedValue({ letra: 'um dois', origem: 'TRANSCRICAO', sincronizada: null })
    montar('/')
    const lista = [1, 2].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    const letra = screen.getByRole('tabpanel', { name: 'Letra' })
    expect(await within(letra).findByText('Letra reconhecida automaticamente a partir do áudio; pode ter erros.')).toBeInTheDocument()
  })

  it('marca a palavra cantada e não mostra as marcas de tempo', async () => {
    obterLetra.mockResolvedValue({
      letra: 'um dois três\nfim',
      origem: 'LRCLIB',
      sincronizada: '[00:00.00] <00:00.00>um <00:01.00>dois <00:02.00>três\n[00:10.00] fim',
    })
    montar('/')
    const lista = [1, 2].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    const letra = screen.getByRole('tabpanel', { name: 'Letra' })
    await within(letra).findByText('um')

    const audio = document.querySelector('audio') as HTMLAudioElement
    Object.defineProperty(audio, 'currentTime', { configurable: true, value: 1.5 })
    act(() => {
      audio.dispatchEvent(new Event('timeupdate'))
    })
    expect(within(letra).getByText('dois')).toHaveAttribute('data-estado', 'agora')
    expect(within(letra).getByText('um')).toHaveAttribute('data-estado', 'feita')
    expect(within(letra).getByText('três')).not.toHaveAttribute('data-estado')
    expect(within(letra).queryByText(/</)).toBeNull()
  })

  it('o palco marca o refrão', async () => {
    obterLetra.mockResolvedValue({
      letra: 'a\nvolta\nb\nvolta',
      origem: 'LRCLIB',
      sincronizada: '[00:00.00] a\n[00:05.00] volta\n[00:10.00] b\n[00:15.00] volta',
    })
    montar('/')
    const lista = [1, 2].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await within(screen.getByRole('tabpanel', { name: 'Letra' })).findAllByText('volta')

    const audio = document.querySelector('audio') as HTMLAudioElement
    const palco = document.querySelector('[data-palco]')
    for (const [posicao, esperado] of [[6, 'true'], [11, 'false']] as const) {
      Object.defineProperty(audio, 'currentTime', { configurable: true, value: posicao })
      act(() => {
        audio.dispatchEvent(new Event('timeupdate'))
      })
      expect(palco).toHaveAttribute('data-refrao', esperado)
    }
  })

  it('nos saltos de posição os versos passados ficam cantados e os futuros limpos', async () => {
    obterLetra.mockResolvedValue({
      letra: 'a b',
      origem: 'LRCLIB',
      sincronizada: ['[00:00.00] aa a1', '[00:10.00] bb b1', '[00:20.00] cc c1', '[00:30.00] dd d1'].join('\n'),
    })
    montar('/')
    const lista = [1, 2].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    const letra = screen.getByRole('tabpanel', { name: 'Letra' })
    await within(letra).findByText('aa')

    const audio = document.querySelector('audio') as HTMLAudioElement
    const irPara = (segundos: number) => {
      Object.defineProperty(audio, 'currentTime', { configurable: true, value: segundos })
      act(() => {
        audio.dispatchEvent(new Event('timeupdate'))
      })
    }
    const estadosDe = (i: number) =>
      [...letra.querySelectorAll('li')[i].querySelectorAll('[data-t]')].map((s) => s.getAttribute('data-estado'))

    irPara(31)
    expect(estadosDe(1)).toEqual(['feita', 'feita'])
    expect(estadosDe(2)).toEqual(['feita', 'feita'])

    irPara(11)
    expect(estadosDe(0)).toEqual(['feita', 'feita'])
    expect(estadosDe(2)).toEqual([null, null])
    expect(estadosDe(3)).toEqual([null, null])
  })

  it('tocar numa parada pula para ela', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    const lista = [1, 2, 3].map(musica)
    act(() => player.tocar(lista[0], lista))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    expect(await screen.findByText('Letra indisponível para esta música.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Paradas' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tocar Música 3' }))
    expect(player.atual?.id).toBe(3)
    expect(screen.getByText('Fim da linha: esta é a última música da fila.')).toBeInTheDocument()
  })

  it('título longo ganha o teto menor (data-longo) e nada é cortado com reticências', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    const longa = { ...musica(1), titulo: 'Uma canção muito comprida sobre cidades e madrugadas vazias' }
    act(() => player.tocar(longa, [longa, musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    const titulo = await screen.findByText(longa.titulo, { selector: 'p' })
    expect(titulo).toHaveAttribute('data-longo', 'true')
    expect(titulo).not.toHaveAttribute('title')
    act(() => player.proxima())
    const curto = screen.getByText('Música 2', { selector: 'p' })
    expect(curto).not.toHaveAttribute('data-longo')
  })

  it('sem conta não oferece a aba de trocar de playlist', async () => {
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))
    await screen.findByText('Letra indisponível para esta música.')
    expect(screen.queryByRole('tab', { name: 'Playlists' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Trocar de playlist' })).not.toBeInTheDocument()
    expect(minhasPlaylists).not.toHaveBeenCalled()
  })

  it('escolher uma playlist toca ela do começo, sem sair da janela', async () => {
    usuario = { id: 1, username: 'ana' }
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    minhasPlaylists.mockResolvedValue([
      { id: 7, nome: 'Estrada', publica: false, donoUsername: 'ana', totalMusicas: 2 },
      { id: 8, nome: 'Vazia', publica: false, donoUsername: 'ana', totalMusicas: 0 },
    ])
    obterPlaylist.mockResolvedValue({
      id: 7, nome: 'Estrada', descricao: null, publica: false, dono: null, souDono: true,
      itens: [10, 11].map((id, i) => ({ itemId: id, posicao: i, musica: musica(id) })),
    })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1), musica(2)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    await userEvent.click(await screen.findByRole('tab', { name: 'Playlists' }))
    const painel = await screen.findByRole('tabpanel', { name: 'Playlists' })
    expect(await within(painel).findByRole('button', { name: 'Tocar Vazia' })).toBeDisabled()
    await userEvent.click(within(painel).getByRole('button', { name: 'Tocar Estrada' }))

    expect(obterPlaylist).toHaveBeenCalledWith(7)
    await screen.findByRole('heading', { name: 'Tocando agora: Música 10' })
    expect(player.fila?.itens.map((m) => m.id)).toEqual([10, 11])
  })

  it('separa as suas playlists das favoritas de outras pessoas', async () => {
    usuario = { id: 1, username: 'ana' }
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    minhasPlaylists.mockResolvedValue([
      { id: 7, nome: 'Estrada', publica: false, donoUsername: 'ana', totalMusicas: 2 },
    ])
    playlistsFavoritas.mockResolvedValue([
      { id: 9, nome: 'Madrugada', publica: true, donoUsername: 'bruno', totalMusicas: 1 },
    ])
    obterPlaylist.mockResolvedValue({
      id: 9, nome: 'Madrugada', descricao: null, publica: true, dono: null, souDono: false,
      itens: [{ itemId: 20, posicao: 0, musica: musica(20) }],
    })
    montar('/')
    act(() => player.tocar(musica(1), [musica(1)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    await userEvent.click(await screen.findByRole('tab', { name: 'Playlists' }))
    const painel = await screen.findByRole('tabpanel', { name: 'Playlists' })
    const suas = await within(painel).findByRole('list', { name: 'Suas playlists' })
    expect(within(suas).getByText('Estrada')).toBeInTheDocument()
    expect(within(suas).getByText('2 músicas')).toBeInTheDocument()
    const favoritas = within(painel).getByRole('list', { name: 'Favoritas de outras pessoas' })
    expect(within(favoritas).getByText('Madrugada')).toBeInTheDocument()
    expect(within(favoritas).getByText('de bruno · 1 música')).toBeInTheDocument()
    await userEvent.click(within(favoritas).getByRole('button', { name: 'Tocar Madrugada' }))

    expect(obterPlaylist).toHaveBeenCalledWith(9)
    await screen.findByRole('heading', { name: 'Tocando agora: Música 20' })
  })

  it('só mostra o grupo que tem playlists', async () => {
    usuario = { id: 1, username: 'ana' }
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    minhasPlaylists.mockResolvedValue([])
    playlistsFavoritas.mockResolvedValue([
      { id: 9, nome: 'Madrugada', publica: true, donoUsername: 'bruno', totalMusicas: 1 },
    ])
    montar('/')
    act(() => player.tocar(musica(1), [musica(1)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    await userEvent.click(await screen.findByRole('tab', { name: 'Playlists' }))
    const painel = await screen.findByRole('tabpanel', { name: 'Playlists' })
    await within(painel).findByRole('list', { name: 'Favoritas de outras pessoas' })
    expect(within(painel).queryByRole('list', { name: 'Suas playlists' })).not.toBeInTheDocument()
  })

  it('enquanto abre uma playlist o botão dela fica ocupado e os outros desativados', async () => {
    usuario = { id: 1, username: 'ana' }
    obterLetra.mockResolvedValue({ letra: null, origem: null })
    minhasPlaylists.mockResolvedValue([
      { id: 7, nome: 'Estrada', publica: false, donoUsername: 'ana', totalMusicas: 2 },
      { id: 8, nome: 'Chuva', publica: false, donoUsername: 'ana', totalMusicas: 3 },
    ])
    obterPlaylist.mockReturnValue(new Promise(() => {}))
    montar('/')
    act(() => player.tocar(musica(1), [musica(1)]))
    await userEvent.click(screen.getByRole('link', { name: 'Olhar pela janela' }))

    await userEvent.click(await screen.findByRole('tab', { name: 'Playlists' }))
    const painel = await screen.findByRole('tabpanel', { name: 'Playlists' })
    await userEvent.click(await within(painel).findByRole('button', { name: 'Tocar Estrada' }))

    const ocupado = within(painel).getByRole('button', { name: 'Tocar Estrada' })
    expect(ocupado).toHaveAttribute('aria-busy', 'true')
    expect(ocupado).toHaveTextContent('Abrindo…')
    expect(within(painel).getByRole('button', { name: 'Tocar Chuva' })).toBeDisabled()
  })
})
