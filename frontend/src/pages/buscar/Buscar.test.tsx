import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { buscarMusicas, listarGeneros } from '../../api/musicas'
import { buscarPlaylistsPublicas } from '../../api/playlists'
import type { BuscaResponse, MusicaResumo } from '../../api/tipos'
import Buscar from './Buscar'

vi.mock('../../api/musicas', async (importar) => ({
  ...(await importar<typeof import('../../api/musicas')>()),
  buscarMusicas: vi.fn(),
  listarGeneros: vi.fn(),
}))
vi.mock('../../api/playlists', () => ({ buscarPlaylistsPublicas: vi.fn() }))
vi.mock('../../player/PlayerContext', () => ({
  usePlayer: () => ({ atual: null, estado: 'parado', tocar: vi.fn(), alternar: vi.fn() }),
}))

function musica(id: number, titulo: string, origem: 'PUBLICADA' | 'JAMENDO' = 'PUBLICADA'): MusicaResumo {
  return { id, titulo, artista: 'Artista', genero: 'POP', duracaoSegundos: 100, capaUrl: null, origem, favorita: null }
}

function publicadas(...itens: MusicaResumo[]) {
  return { conteudo: itens, pagina: 0, totalPaginas: 1, totalItens: itens.length }
}

function resposta(parcial: Partial<BuscaResponse> = {}): BuscaResponse {
  return {
    publicadas: publicadas(musica(1, 'Maré de Março')),
    jamendo: { itens: [musica(2, 'Mar Aberto', 'JAMENDO')], pagina: 0, temMais: true },
    externoIndisponivel: false,
    ...parcial,
  }
}

async function abrir() {
  render(
    <MemoryRouter>
      <Buscar />
    </MemoryRouter>,
  )
  await act(async () => {})
}

async function digitar(texto: string) {
  fireEvent.change(screen.getByLabelText('Buscar músicas'), { target: { value: texto } })
  await act(async () => {
    vi.advanceTimersByTime(300)
  })
}

describe('Buscar', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(buscarMusicas).mockReset().mockResolvedValue(resposta())
    vi.mocked(listarGeneros).mockReset().mockResolvedValue([{ valor: 'POP', rotulo: 'Pop' }])
    vi.mocked(buscarPlaylistsPublicas)
      .mockReset()
      .mockResolvedValue({ conteudo: [], pagina: 0, totalPaginas: 0, totalItens: 0 })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('digitar "mar" busca uma vez após 300 ms e mostra as duas seções', async () => {
    await abrir()
    vi.mocked(buscarMusicas).mockClear()
    fireEvent.change(screen.getByLabelText('Buscar músicas'), { target: { value: 'mar' } })
    await act(async () => {
      vi.advanceTimersByTime(299)
    })
    expect(buscarMusicas).not.toHaveBeenCalled()
    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    expect(buscarMusicas).toHaveBeenCalledTimes(1)
    expect(buscarMusicas).toHaveBeenCalledWith(expect.objectContaining({ q: 'mar' }))
    expect(screen.getByRole('heading', { name: 'Publicadas Aqui' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Músicas Populares' })).toBeInTheDocument()
    expect(screen.getByText('Maré de Março')).toBeInTheDocument()
    expect(screen.getByText('Mar Aberto')).toBeInTheDocument()
    // o rótulo do gênero vem de /api/generos
    expect(screen.getAllByText('Pop').length).toBeGreaterThan(0)
  })

  it('externoIndisponivel troca "Músicas Populares" pela frase do Jamendo', async () => {
    vi.mocked(buscarMusicas).mockResolvedValue(
      resposta({ externoIndisponivel: true, jamendo: { itens: [], pagina: 0, temMais: false } }),
    )
    await abrir()
    await digitar('mar')
    expect(screen.getByText('O Jamendo não respondeu. Mostrando só as músicas publicadas aqui.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Músicas Populares' })).not.toBeInTheDocument()
  })

  it('"Mostrar mais" em Músicas Populares pede paginaJamendo 1 e mantém os itens', async () => {
    await abrir()
    await digitar('mar')
    vi.mocked(buscarMusicas).mockResolvedValueOnce(
      resposta({ jamendo: { itens: [musica(3, 'Maresia', 'JAMENDO')], pagina: 1, temMais: false } }),
    )
    const secao = screen.getByRole('region', { name: 'Músicas Populares' })
    await act(async () => {
      fireEvent.click(within(secao).getByRole('button', { name: 'Mostrar mais' }))
    })
    expect(buscarMusicas).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'mar', paginaJamendo: 1 }))
    expect(screen.getByText('Mar Aberto')).toBeInTheDocument()
    expect(screen.getByText('Maresia')).toBeInTheDocument()
    expect(within(secao).queryByRole('button', { name: 'Mostrar mais' })).not.toBeInTheDocument()
  })

  it('"Mostrar mais" com Jamendo fora do ar mantém os itens e avisa', async () => {
    await abrir()
    await digitar('mar')
    vi.mocked(buscarMusicas).mockResolvedValueOnce(
      resposta({ externoIndisponivel: true, jamendo: { itens: [], pagina: 0, temMais: false } }),
    )
    const secao = screen.getByRole('region', { name: 'Músicas Populares' })
    await act(async () => {
      fireEvent.click(within(secao).getByRole('button', { name: 'Mostrar mais' }))
    })
    expect(screen.getByText('Mar Aberto')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Músicas Populares' })).toBeInTheDocument()
    expect(screen.getByText(/O Jamendo não respondeu/)).toBeInTheDocument()
  })

  it('abas seguem o padrão ARIA: setas, Home, End, tabindex e painéis próprios', async () => {
    await abrir()
    const musicas = screen.getByRole('tab', { name: 'Músicas' })
    const playlists = screen.getByRole('tab', { name: 'Playlists' })
    expect(musicas).toHaveAttribute('aria-selected', 'true')
    expect(musicas).toHaveAttribute('tabindex', '0')
    expect(playlists).toHaveAttribute('tabindex', '-1')
    expect(musicas.getAttribute('aria-controls')).not.toBe(playlists.getAttribute('aria-controls'))
    const painel = screen.getByRole('tabpanel')
    expect(painel).toHaveAttribute('id', musicas.getAttribute('aria-controls'))
    expect(painel).toHaveAttribute('aria-labelledby', musicas.id)

    musicas.focus()
    fireEvent.keyDown(musicas, { key: 'ArrowRight' })
    expect(playlists).toHaveAttribute('aria-selected', 'true')
    expect(playlists).toHaveFocus()
    expect(playlists).toHaveAttribute('tabindex', '0')
    expect(musicas).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', playlists.id)

    fireEvent.keyDown(playlists, { key: 'ArrowRight' })
    expect(musicas).toHaveFocus()
    fireEvent.keyDown(musicas, { key: 'End' })
    expect(playlists).toHaveFocus()
    fireEvent.keyDown(playlists, { key: 'Home' })
    expect(musicas).toHaveFocus()
    fireEvent.keyDown(musicas, { key: 'ArrowLeft' })
    expect(playlists).toHaveFocus()
    expect(playlists).toHaveAttribute('aria-selected', 'true')
  })

  it('1 letra não chama a API e mostra a dica', async () => {
    await abrir()
    vi.mocked(buscarMusicas).mockClear()
    await digitar('m')
    expect(buscarMusicas).not.toHaveBeenCalled()
    expect(screen.getByText('Digite pelo menos 2 letras.')).toBeInTheDocument()
  })

  it('sem resultados mostra a frase de vazio com o termo', async () => {
    vi.mocked(buscarMusicas).mockResolvedValue(
      resposta({ publicadas: publicadas(), jamendo: { itens: [], pagina: 0, temMais: false } }),
    )
    await abrir()
    await digitar('zzz')
    expect(screen.getByRole('heading', { name: 'Nada encontrado para “zzz”' })).toBeInTheDocument()
    expect(screen.getByText('Tente outro nome ou outro gênero.')).toBeInTheDocument()
  })

  it('no vazio, Limpar busca esvazia o campo e devolve o foco a ele', async () => {
    vi.mocked(buscarMusicas).mockResolvedValue(
      resposta({ publicadas: publicadas(), jamendo: { itens: [], pagina: 0, temMais: false } }),
    )
    await abrir()
    await digitar('zzz')
    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
    const campo = screen.getByRole('searchbox', { name: 'Buscar músicas' })
    expect(campo).toHaveValue('')
    expect(campo).toHaveFocus()
  })

  it('ignora a resposta atrasada de uma busca anterior', async () => {
    let resolverPrimeira: (r: BuscaResponse) => void = () => {}
    vi.mocked(buscarMusicas)
      .mockReset()
      .mockImplementationOnce(() => new Promise<BuscaResponse>((r) => (resolverPrimeira = r)))
      .mockResolvedValue(resposta({ publicadas: publicadas(musica(9, 'Nova')) }))
    await abrir()
    await digitar('mar')
    await act(async () => {
      resolverPrimeira(resposta({ publicadas: publicadas(musica(8, 'Velha')) }))
    })
    expect(screen.getByText('Nova')).toBeInTheDocument()
    expect(screen.queryByText('Velha')).not.toBeInTheDocument()
  })

  it('mostra a mensagem da API quando a busca falha', async () => {
    vi.mocked(buscarMusicas).mockRejectedValue(new ErroApi(400, 'Digite pelo menos 2 letras.'))
    await abrir()
    expect(screen.getByRole('alert')).toHaveTextContent('Digite pelo menos 2 letras.')
  })
})
