import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { obterLetra, obterMusica } from '../../api/musicas'
import { adicionarMusica, criarPlaylist, minhasPlaylists } from '../../api/playlists'
import type { MusicaDetalhe, PlaylistDetalhe, UsuarioResponse } from '../../api/tipos'
import Musica from './Musica'

vi.mock('../../api/musicas', async (importar) => ({
  ...(await importar<typeof import('../../api/musicas')>()),
  obterMusica: vi.fn(),
  obterLetra: vi.fn(),
}))
vi.mock('../../api/playlists', () => ({
  minhasPlaylists: vi.fn(),
  criarPlaylist: vi.fn(),
  adicionarMusica: vi.fn(),
}))

const tocar = vi.fn()
vi.mock('../../player/PlayerContext', () => ({
  usePlayer: () => ({ atual: null, estado: 'parado', tocar, alternar: vi.fn() }),
}))

let usuario: UsuarioResponse | null = null
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ usuario, carregando: false }),
}))

function detalhe(parcial: Partial<MusicaDetalhe> = {}): MusicaDetalhe {
  return {
    id: 7,
    titulo: 'Maré de Março',
    artista: 'Banda Azul',
    genero: 'POP',
    duracaoSegundos: 185,
    capaUrl: null,
    origem: 'PUBLICADA',
    favorita: null,
    publicador: { username: 'ana', nomeExibicao: 'Ana Lima' },
    licencaUrl: null,
    licencaNome: null,
    permiteDownload: false,
    podeBaixar: false,
    temCapa: false,
    temVideo: false,
    temLetra: true,
    souPublicador: false,
    ...parcial,
  }
}

function Destino() {
  const l = useLocation()
  return <p data-testid="destino">{l.pathname + l.search}</p>
}

function abrir() {
  render(
    <MemoryRouter initialEntries={['/musica/7']}>
      <Routes>
        <Route path="/musica/:id" element={<Musica />} />
        <Route path="/entrar" element={<Destino />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Musica', () => {
  beforeEach(() => {
    usuario = null
    tocar.mockReset()
    vi.mocked(obterMusica).mockReset().mockResolvedValue(detalhe())
    vi.mocked(obterLetra).mockReset().mockResolvedValue({ letra: 'Primeira linha\nSegunda linha', origem: 'PUBLICADOR', sincronizada: null })
    vi.mocked(minhasPlaylists).mockReset().mockResolvedValue([])
    vi.mocked(criarPlaylist).mockReset()
    vi.mocked(adicionarMusica).mockReset()
  })

  it('sem sessão mostra título e letra, e "Adicionar à playlist" leva ao login', async () => {
    abrir()
    expect(await screen.findByRole('heading', { level: 1, name: 'Maré de Março' })).toBeInTheDocument()
    expect(await screen.findByText(/Primeira linha/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Favoritar/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'Adicionar à playlist' }))
    expect(await screen.findByTestId('destino')).toHaveTextContent('/entrar?voltar=/musica/7')
  })

  it('música do Jamendo mostra o crédito com link para a licença', async () => {
    vi.mocked(obterMusica).mockResolvedValue(
      detalhe({
        origem: 'JAMENDO',
        publicador: null,
        licencaNome: 'CC BY 4.0',
        licencaUrl: 'https://creativecommons.org/licenses/by/4.0/',
      }),
    )
    abrir()
    const link = await screen.findByRole('link', { name: 'CC BY 4.0' })
    expect(link).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link.closest('p')).toHaveTextContent('Música de Banda Azul no Jamendo, licença CC BY 4.0')
  })

  it('Jamendo com URL de licença mas sem nome ainda mostra o link "licença"', async () => {
    vi.mocked(obterMusica).mockResolvedValue(
      detalhe({ origem: 'JAMENDO', publicador: null, licencaNome: null, licencaUrl: 'https://cc.example/by' }),
    )
    abrir()
    const link = await screen.findByRole('link', { name: 'licença' })
    expect(link).toHaveAttribute('href', 'https://cc.example/by')
    expect(link.closest('p')).toHaveTextContent('Música de Banda Azul no Jamendo, licença')
  })

  it('trocar a rota de /musica/1 para /musica/2 busca a música 2 e mostra o título novo', async () => {
    vi.mocked(obterMusica).mockImplementation(async (id: number) =>
      detalhe({ id, titulo: id === 1 ? 'Primeira Faixa' : 'Segunda Faixa' }),
    )
    function Troca() {
      const navegar = useNavigate()
      return <button onClick={() => navegar('/musica/2')}>ir para a 2</button>
    }
    render(
      <MemoryRouter initialEntries={['/musica/1']}>
        <Troca />
        <Routes>
          <Route path="/musica/:id" element={<Musica />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'Primeira Faixa' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'ir para a 2' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Segunda Faixa' })).toBeInTheDocument()
    expect(obterMusica).toHaveBeenCalledWith(2)
    expect(screen.queryByRole('heading', { level: 1, name: 'Primeira Faixa' })).not.toBeInTheDocument()
  })

  it('música publicada mostra quem publicou', async () => {
    abrir()
    expect(await screen.findByText(/Publicada por Ana Lima/)).toBeInTheDocument()
  })

  it('sem letra mostra o aviso', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe({ temLetra: false }))
    vi.mocked(obterLetra).mockResolvedValue({ letra: null, origem: null, sincronizada: null })
    abrir()
    expect(await screen.findByText('Letra indisponível para esta música.')).toBeInTheDocument()
  })

  it('letra reconhecida do áudio avisa que pode ter erros', async () => {
    vi.mocked(obterLetra).mockResolvedValue({ letra: 'Primeira linha', origem: 'TRANSCRICAO', sincronizada: null })
    abrir()
    expect(await screen.findByText('Letra reconhecida automaticamente a partir do áudio; pode ter erros.')).toBeInTheDocument()
  })

  it('falha ao buscar a letra não derruba a página', async () => {
    vi.mocked(obterLetra).mockRejectedValue(new ErroApi(500, 'x'))
    abrir()
    expect(await screen.findByRole('heading', { level: 1, name: 'Maré de Março' })).toBeInTheDocument()
    expect(await screen.findByText('Letra indisponível para esta música.')).toBeInTheDocument()
  })

  it('música inexistente (404) avisa que não está mais disponível', async () => {
    vi.mocked(obterMusica).mockRejectedValue(new ErroApi(404, 'Não encontrada'))
    abrir()
    expect(await screen.findByText('Esta música não está mais disponível.')).toBeInTheDocument()
  })

  it('"Tocar" toca a música como fila de um item', async () => {
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Tocar' }))
    expect(tocar).toHaveBeenCalledTimes(1)
    const [musica, lista] = tocar.mock.calls[0]
    expect(musica).toMatchObject({ id: 7, titulo: 'Maré de Março', artista: 'Banda Azul', origem: 'PUBLICADA' })
    expect(lista).toEqual([musica])
  })

  it('dono vê "Editar" e visitante não', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe({ souPublicador: true, favorita: false }))
    usuario = { id: 1, username: 'ana', nomeExibicao: 'Ana Lima', instrumentoPrincipal: null }
    abrir()
    const editar = await screen.findByRole('link', { name: 'Editar' })
    expect(editar).toHaveAttribute('href', '/musica/7/editar')
    expect(screen.getByRole('button', { name: /^Favoritar/ })).toBeInTheDocument()
  })

  it('no diálogo, criar "Viagem" cria a playlist e adiciona a música com o novo id', async () => {
    usuario = { id: 1, username: 'ana', nomeExibicao: 'Ana Lima', instrumentoPrincipal: null }
    vi.mocked(obterMusica).mockResolvedValue(detalhe({ favorita: false }))
    vi.mocked(criarPlaylist).mockResolvedValue({
      id: 42,
      nome: 'Viagem',
      descricao: null,
      publica: false,
      dono: { username: 'ana', nomeExibicao: 'Ana Lima' },
      souDono: true,
      favorita: null,
      itens: [],
    } satisfies PlaylistDetalhe)
    vi.mocked(adicionarMusica).mockResolvedValue({ itemId: 1, posicao: 0, musica: detalhe() })

    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar à playlist' }))
    // sem playlists, o formulário de nova já vem aberto
    fireEvent.change(await screen.findByLabelText('Nome da nova playlist'), { target: { value: 'Viagem' } })
    fireEvent.click(screen.getByRole('button', { name: 'Criar e adicionar' }))

    await waitFor(() => expect(adicionarMusica).toHaveBeenCalledWith(42, 7))
    expect(criarPlaylist).toHaveBeenCalledWith({ nome: 'Viagem' })
    expect(await screen.findByText('Adicionada a Viagem.')).toBeInTheDocument()
  })

  it('no diálogo, nome vazio mostra o erro ligado ao campo', async () => {
    usuario = { id: 1, username: 'ana', nomeExibicao: 'Ana Lima', instrumentoPrincipal: null }
    vi.mocked(obterMusica).mockResolvedValue(detalhe({ favorita: false }))
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar à playlist' }))
    const campo = await screen.findByLabelText('Nome da nova playlist')
    expect(campo).toHaveAttribute('maxlength', '80')
    fireEvent.click(screen.getByRole('button', { name: 'Criar e adicionar' }))
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(campo).toHaveAccessibleDescription('Dê um nome à playlist.')
  })

  it('no diálogo, escolher uma playlist existente adiciona e anuncia', async () => {
    usuario = { id: 1, username: 'ana', nomeExibicao: 'Ana Lima', instrumentoPrincipal: null }
    vi.mocked(minhasPlaylists).mockResolvedValue([
      { id: 3, nome: 'Estrada', publica: false, donoUsername: 'ana', totalMusicas: 2 },
    ])
    vi.mocked(adicionarMusica).mockResolvedValue({ itemId: 1, posicao: 2, musica: detalhe() })
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar à playlist' }))
    fireEvent.click(await screen.findByRole('button', { name: /Estrada/ }))
    await waitFor(() => expect(adicionarMusica).toHaveBeenCalledWith(3, 7))
    expect(await screen.findByText('Adicionada a Estrada.')).toBeInTheDocument()
  })
})
