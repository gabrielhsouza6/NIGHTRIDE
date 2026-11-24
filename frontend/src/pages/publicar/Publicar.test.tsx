import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { apagarMusica, editarMusica, listarGeneros, obterLetra, obterMusica, publicarMusica } from '../../api/musicas'
import type { MusicaDetalhe } from '../../api/tipos'
import { lerDuracao } from './lerDuracao'
import Publicar from './Publicar'

vi.mock('../../api/musicas', async (importar) => ({
  ...(await importar<typeof import('../../api/musicas')>()),
  listarGeneros: vi.fn(),
  obterMusica: vi.fn(),
  obterLetra: vi.fn(),
  publicarMusica: vi.fn(),
  editarMusica: vi.fn(),
  apagarMusica: vi.fn(),
}))
vi.mock('./lerDuracao', () => ({ lerDuracao: vi.fn() }))

const MSG_AUDIO = 'Envie um arquivo MP3, OGG, WAV ou M4A de até 20 MB.'

function detalhe(parcial: Partial<MusicaDetalhe> = {}): MusicaDetalhe {
  return {
    id: 7,
    titulo: 'Maré de Março',
    artista: 'Banda Azul',
    genero: 'POP',
    duracaoSegundos: 185,
    capaUrl: '/api/musicas/7/capa',
    origem: 'PUBLICADA',
    favorita: null,
    publicador: { username: 'ana', nomeExibicao: 'Ana Lima' },
    licencaUrl: null,
    licencaNome: null,
    permiteDownload: true,
    podeBaixar: true,
    temCapa: true,
    temVideo: false,
    temLetra: true,
    souPublicador: true,
    ...parcial,
  }
}

function Destino() {
  const l = useLocation()
  return <p data-testid="destino">{l.pathname}</p>
}

function abrir(rota: string) {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/publicar" element={<Publicar />} />
        <Route path="/musica/:id/editar" element={<Publicar />} />
        <Route path="*" element={<Destino />} />
      </Routes>
    </MemoryRouter>,
  )
}

const mp3 = () => new File(['x'], 'faixa.mp3', { type: 'audio/mpeg' })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(listarGeneros).mockResolvedValue([
    { valor: 'POP', rotulo: 'Pop' },
    { valor: 'ROCK', rotulo: 'Rock' },
    { valor: 'OUTRO', rotulo: 'Outro' },
  ])
  vi.mocked(obterLetra).mockResolvedValue({ letra: 'Linha um', origem: 'PUBLICADOR', sincronizada: null })
  URL.createObjectURL = vi.fn(() => 'blob:previa')
  URL.revokeObjectURL = vi.fn()
})

describe('Publicar', () => {
  it('sem áudio mostra erro no campo e não chama a API', async () => {
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    expect(await screen.findByText('Escolha o arquivo de áudio da música.')).toBeInTheDocument()
    expect(publicarMusica).not.toHaveBeenCalled()
  })

  it('rejeita áudio de tipo errado antes de enviar', async () => {
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), {
      target: { files: [new File(['x'], 'nota.txt', { type: 'text/plain' })] },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    expect(await screen.findByText(MSG_AUDIO)).toBeInTheDocument()
    expect(publicarMusica).not.toHaveBeenCalled()
  })

  it('publica com a duração lida do arquivo e vai para a música', async () => {
    vi.mocked(lerDuracao).mockResolvedValue(201)
    vi.mocked(publicarMusica).mockResolvedValue(detalhe({ id: 42 }))
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    const audio = mp3()
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [audio] } })
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    await waitFor(() => expect(screen.getByTestId('destino')).toHaveTextContent('/musica/42'))
    expect(publicarMusica).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Minha faixa', duracaoSegundos: 201, permiteDownload: true, removerCapa: false }),
      audio,
      undefined,
    )
  })

  it('mostra erro de campo vindo da API sob o áudio', async () => {
    vi.mocked(lerDuracao).mockResolvedValue(60)
    vi.mocked(publicarMusica).mockRejectedValue(new ErroApi(400, 'Dados inválidos.', { audio: MSG_AUDIO }))
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    expect(await screen.findByText(MSG_AUDIO)).toBeInTheDocument()
    expect(screen.getByLabelText('Arquivo de áudio')).toHaveAttribute('aria-invalid', 'true')
  })

  it('avisa quando o áudio não tem duração legível', async () => {
    vi.mocked(lerDuracao).mockRejectedValue(new Error('x'))
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    expect(await screen.findByText('Não conseguimos ler este áudio. Tente MP3, OGG, WAV ou M4A.')).toBeInTheDocument()
    expect(publicarMusica).not.toHaveBeenCalled()
  })
  it('depois de enviar inválido, o foco vai ao primeiro campo com erro', async () => {
    abrir('/publicar')
    await screen.findByLabelText('Título')
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    await waitFor(() => expect(screen.getByLabelText('Arquivo de áudio')).toHaveFocus())
  })

  it('erro de campo do servidor leva o foco ao campo', async () => {
    vi.mocked(lerDuracao).mockResolvedValue(60)
    vi.mocked(publicarMusica).mockRejectedValue(new ErroApi(400, 'Dados inválidos.', { titulo: 'Título já usado.' }))
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    expect(await screen.findByText('Título já usado.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Título')).toHaveFocus())
  })

  it('revoga a URL da prévia ao trocar a capa e ao sair', async () => {
    const urls = ['blob:um', 'blob:dois']
    URL.createObjectURL = vi.fn(() => urls.shift() ?? 'blob:extra')
    abrir('/publicar')
    const entrada = await screen.findByLabelText('Arquivo da capa')
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } })
    await screen.findByAltText('Prévia da capa')
    fireEvent.change(entrada, { target: { files: [new File(['y'], 'b.jpg', { type: 'image/jpeg' })] } })
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:um'))
    cleanup()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:dois')
  })
})

describe('Editar', () => {
  it('carrega os dados e envia removerCapa ao marcar "Remover capa"', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    vi.mocked(editarMusica).mockResolvedValue(detalhe())
    abrir('/musica/7/editar')
    expect(await screen.findByDisplayValue('Maré de Março')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Banda Azul')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Linha um')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Remover capa'))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(screen.getByTestId('destino')).toHaveTextContent('/musica/7'))
    expect(editarMusica).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ titulo: 'Maré de Março', duracaoSegundos: 185, removerCapa: true }),
      undefined,
      undefined,
    )
  })

  it('quem não publicou não vê o formulário', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe({ souPublicador: false }))
    abrir('/musica/7/editar')
    expect(await screen.findByText('Só quem publicou pode editar esta música.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Salvar alterações' })).not.toBeInTheDocument()
  })

  it('música inexistente mostra aviso', async () => {
    vi.mocked(obterMusica).mockRejectedValue(new ErroApi(404, 'x'))
    abrir('/musica/7/editar')
    expect(await screen.findByText('Esta música não está mais disponível.')).toBeInTheDocument()
  })

  it('apaga depois de confirmar e volta ao início', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    vi.mocked(apagarMusica).mockResolvedValue(undefined)
    abrir('/musica/7/editar')
    await screen.findByDisplayValue('Maré de Março')
    await userEvent.click(screen.getByRole('button', { name: 'Apagar música' }))
    expect(screen.getByText('Apagar “Maré de Março”? Isso tira a música de todas as playlists.')).toBeInTheDocument()
    expect(apagarMusica).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    await waitFor(() => expect(screen.getByTestId('destino')).toHaveTextContent('/'))
    expect(apagarMusica).toHaveBeenCalledWith(7)
  })

  it('falha ao ler a letra mostra o erro, sem formulário', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    vi.mocked(obterLetra).mockRejectedValue(new ErroApi(503, 'Servidor indisponível.'))
    abrir('/musica/7/editar')
    expect(await screen.findByRole('alert')).toHaveTextContent('Servidor indisponível.')
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Salvar alterações' })).not.toBeInTheDocument()
    expect(editarMusica).not.toHaveBeenCalled()
  })

  it('sem duração guardada e sem áudio novo, bloqueia o salvamento', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe({ duracaoSegundos: null }))
    abrir('/musica/7/editar')
    await screen.findByDisplayValue('Maré de Março')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(await screen.findByText(/Escolha o arquivo de áudio de novo/)).toBeInTheDocument()
    expect(editarMusica).not.toHaveBeenCalled()
  })

  it('cancelar a exclusão devolve o foco a "Apagar música"', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    abrir('/musica/7/editar')
    await screen.findByDisplayValue('Maré de Março')
    await userEvent.click(screen.getByRole('button', { name: 'Apagar música' }))
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/Apagar “Maré de Março”\?/)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Apagar música' })).toHaveFocus())
  })

  it('falha ao apagar mostra o erro e fica na página', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    vi.mocked(apagarMusica).mockRejectedValue(new ErroApi(500, 'Não foi possível apagar.'))
    abrir('/musica/7/editar')
    await screen.findByDisplayValue('Maré de Março')
    await userEvent.click(screen.getByRole('button', { name: 'Apagar música' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    expect(await screen.findByText('Não foi possível apagar.')).toBeInTheDocument()
    expect(screen.queryByTestId('destino')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apagar música' })).toBeInTheDocument()
  })
})
