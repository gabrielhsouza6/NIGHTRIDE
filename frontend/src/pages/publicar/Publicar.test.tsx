import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { apagarMusica, editarMusica, listarGeneros, obterLetra, obterMusica, publicarMusica } from '../../api/musicas'
import { analiseDisponivel, cancelarAnalise, consultarAnalise, criarAnalise } from '../../api/analises'
import type { AnaliseResponse, MusicaDetalhe } from '../../api/tipos'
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
vi.mock('../../api/analises', () => ({
  analiseDisponivel: vi.fn(),
  criarAnalise: vi.fn(),
  consultarAnalise: vi.fn(),
  cancelarAnalise: vi.fn(),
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
  vi.mocked(analiseDisponivel).mockResolvedValue(false)
  vi.mocked(cancelarAnalise).mockResolvedValue(undefined)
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

  it('apaga depois de confirmar e volta ao Painel', async () => {
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    vi.mocked(apagarMusica).mockResolvedValue(undefined)
    abrir('/musica/7/editar')
    await screen.findByDisplayValue('Maré de Março')
    await userEvent.click(screen.getByRole('button', { name: 'Apagar música' }))
    expect(screen.getByText('Apagar “Maré de Março”? Isso tira a música de todas as playlists.')).toBeInTheDocument()
    expect(apagarMusica).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    await waitFor(() => expect(screen.getByTestId('destino')).toHaveTextContent(/^\/painel$/))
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

function analiseDe(parcial: Partial<AnaliseResponse>): AnaliseResponse {
  return {
    estado: 'OUVINDO',
    posicaoNaFila: 0,
    progresso: 0.3,
    segundosOuvidos: 50,
    duracao: 185,
    palavras: [],
    idioma: 'pt',
    mensagemErro: null,
    ...parcial,
  }
}

const OUVIDAS = [
  { texto: 'linha', inicio: 1, fim: 1.4 },
  { texto: 'um', inicio: 1.5, fim: 1.9 },
]

async function escreverLetra(texto: string) {
  const campo = await screen.findByRole('textbox', { name: 'Letra' })
  await userEvent.clear(campo)
  await userEvent.type(campo, texto)
}

describe('Letra', () => {
  it('semReconhecimentoSoOfereceAMao', async () => {
    abrir('/publicar')
    expect(await screen.findByText('O reconhecimento da letra não está ativo neste servidor.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reconhecer com o modelo' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Marcar à mão' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('comReconhecimentoComecaNoModelo', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    abrir('/publicar')
    const modelo = await screen.findByRole('button', { name: 'Reconhecer com o modelo' })
    expect(modelo).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Marcar à mão' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Escolha o áudio acima para o modelo ouvir a música.')).toBeInTheDocument()
  })

  it('escolherOAudioIniciaAAnalise', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockResolvedValue(analiseDe({ estado: 'NA_FILA' }))
    abrir('/publicar')
    await screen.findByRole('button', { name: 'Reconhecer com o modelo' })
    const audio = mp3()
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [audio] } })
    await waitFor(() => expect(criarAnalise).toHaveBeenCalledWith({ audio }))
  })

  it('analiseProntaEnviaALetraComTempos', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockResolvedValue(analiseDe({ estado: 'PRONTA', progresso: 1, palavras: OUVIDAS }))
    vi.mocked(lerDuracao).mockResolvedValue(185)
    vi.mocked(publicarMusica).mockResolvedValue(detalhe({ id: 42 }))
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await screen.findByText(/concluído em/)
    await escreverLetra('Linha um')
    await screen.findByText(/palavras casaram/)
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    await waitFor(() => expect(publicarMusica).toHaveBeenCalled())
    const dados = vi.mocked(publicarMusica).mock.calls[0][0]
    expect(dados.letra).toBe('Linha um')
    expect(dados.letraSincronizada?.startsWith('[')).toBe(true)
    expect(dados.letraSincronizada).toContain('<00:01.00>Linha')
  })

  it('enviarLogoDepoisDeDigitarNuncaDesalinhaTextoETempos', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockResolvedValue(analiseDe({ estado: 'PRONTA', progresso: 1, palavras: OUVIDAS }))
    vi.mocked(lerDuracao).mockResolvedValue(185)
    vi.mocked(publicarMusica).mockResolvedValue(detalhe({ id: 42 }))
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await screen.findByText(/concluído em/)
    const campo = await screen.findByRole('textbox', { name: 'Letra' })
    fireEvent.change(campo, { target: { value: 'Linha um dois' } })
    fireEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    await waitFor(() => expect(publicarMusica).toHaveBeenCalled())
    const dados = vi.mocked(publicarMusica).mock.calls[0][0]
    const palavrasDe = (texto: string) => texto.replace(/\[[^\]]*\]|<[^>]*>/g, ' ').split(/\s+/).filter(Boolean)
    expect(dados.letra).toBe('Linha um dois')
    if (dados.letraSincronizada) expect(palavrasDe(dados.letraSincronizada)).toEqual(palavrasDe(dados.letra ?? ''))
  })

  it('analiseNaoTerminadaEnviaSemTempos', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockResolvedValue(analiseDe({ estado: 'OUVINDO' }))
    vi.mocked(lerDuracao).mockResolvedValue(185)
    vi.mocked(publicarMusica).mockResolvedValue(detalhe({ id: 42 }))
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await escreverLetra('Linha um')
    expect(await screen.findByText('A letra vai sem tempo: a análise não terminou.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    await waitFor(() => expect(publicarMusica).toHaveBeenCalled())
    const dados = vi.mocked(publicarMusica).mock.calls[0][0]
    expect(dados.letra).toBe('Linha um')
    expect(dados.letraSincronizada).toBeUndefined()
  })

  it('aMaoIncompletoNaoEnvia', async () => {
    vi.mocked(lerDuracao).mockResolvedValue(185)
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await escreverLetra('um dois')
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    expect(await screen.findByText('Marque o tempo de todas as palavras (faltam 2).')).toBeInTheDocument()
    expect(publicarMusica).not.toHaveBeenCalled()
  })

  it('editarSoOTituloNaoReenviaTempos', async () => {
    const guardada = '[00:01.00] <00:01.00>Linha <00:01.50>um'
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockReturnValue(new Promise(() => {}))
    vi.mocked(obterLetra).mockResolvedValue({ letra: 'Linha um', origem: 'PUBLICADOR', sincronizada: guardada })
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    vi.mocked(editarMusica).mockResolvedValue(detalhe())
    abrir('/musica/7/editar')
    const titulo = await screen.findByDisplayValue('Maré de Março')
    await userEvent.type(titulo, ' II')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(editarMusica).toHaveBeenCalled())
    const dados = vi.mocked(editarMusica).mock.calls[0][1]
    expect(dados.titulo).toBe('Maré de Março II')
    // O servidor mantém os tempos guardados quando o texto não muda: não há por que reenviar.
    expect(dados.letraSincronizada).toBeUndefined()
    expect(screen.queryByText(/A letra vai sem tempo/)).not.toBeInTheDocument()
  })

  it('editarALetraRealinhaOsTemposGuardadosEEnvia', async () => {
    const guardada = '[00:01.00] <00:01.00>Linha <00:01.50>um'
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(obterLetra).mockResolvedValue({ letra: 'Linha um', origem: 'PUBLICADOR', sincronizada: guardada })
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    vi.mocked(editarMusica).mockResolvedValue(detalhe())
    abrir('/musica/7/editar')
    await screen.findByDisplayValue('Maré de Março')
    await escreverLetra('Linha um dois')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(editarMusica).toHaveBeenCalled())
    const dados = vi.mocked(editarMusica).mock.calls[0][1]
    expect(dados.letraSincronizada).toContain('<00:01.00>Linha <00:01.50>um <00:01.80>dois')
  })

  it('comAudioNovoOsTemposGuardadosNaoEntramNemNaMarcacaoAMao', async () => {
    const guardada = '[00:01.00] <00:01.00>Linha <00:01.50>um'
    vi.mocked(obterLetra).mockResolvedValue({ letra: 'Linha um', origem: 'PUBLICADOR', sincronizada: guardada })
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    abrir('/musica/7/editar')
    await screen.findByDisplayValue('Maré de Março')
    expect(await screen.findByText('2 de 2 palavras marcadas')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Trocar o áudio'), { target: { files: [mp3()] } })
    expect(await screen.findByText('0 de 2 palavras marcadas')).toBeInTheDocument()
  })

  it('trocarDeModoNaoApagaAsMarcasAMao', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockReturnValue(new Promise(() => {}))
    abrir('/publicar')
    await screen.findByRole('button', { name: 'Reconhecer com o modelo' })
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await escreverLetra('Linha um')
    await userEvent.click(screen.getByRole('button', { name: 'Marcar à mão' }))
    const caixa = await screen.findByLabelText('Segundos de Linha')
    await userEvent.type(caixa, '3')
    await userEvent.tab()
    expect(screen.getByLabelText('Segundos de Linha')).toHaveValue('3.00')

    await userEvent.click(screen.getByRole('button', { name: 'Reconhecer com o modelo' }))
    await userEvent.click(screen.getByRole('button', { name: 'Marcar à mão' }))
    expect(await screen.findByLabelText('Segundos de Linha')).toHaveValue('3.00')
    expect(screen.getByText('1 de 2 palavras marcadas')).toBeInTheDocument()
  })

  it('voltarAoModoDoModeloNaoReanalisa', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockResolvedValue(analiseDe({ estado: 'PRONTA', progresso: 1, palavras: OUVIDAS }))
    abrir('/publicar')
    await screen.findByRole('button', { name: 'Reconhecer com o modelo' })
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await screen.findByText(/concluído em/)
    await userEvent.click(screen.getByRole('button', { name: 'Marcar à mão' }))
    await userEvent.click(screen.getByRole('button', { name: 'Reconhecer com o modelo' }))
    expect(await screen.findByText(/concluído em/)).toBeInTheDocument()
    expect(criarAnalise).toHaveBeenCalledTimes(1)
  })

  it('aMaoComMarcaForaDeOrdemNaoEnviaEDizQualPalavra', async () => {
    vi.mocked(lerDuracao).mockResolvedValue(185)
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await escreverLetra('um dois')
    await userEvent.type(screen.getByLabelText('Segundos de um'), '5')
    await userEvent.tab()
    await userEvent.type(screen.getByLabelText('Segundos de dois'), '2')
    await userEvent.tab()
    expect(screen.getByLabelText('Segundos de dois')).toBeInvalid()
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    expect(
      await screen.findByText('O tempo de "dois" (0:02.0) vem antes do da palavra anterior.'),
    ).toBeInTheDocument()
    expect(publicarMusica).not.toHaveBeenCalled()
  })

  it('modeloQueNaoReconheceNenhumaPalavraEnviaSemTemposEDizPorque', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockResolvedValue('a1')
    vi.mocked(consultarAnalise).mockResolvedValue(analiseDe({ estado: 'PRONTA', progresso: 1, palavras: OUVIDAS }))
    vi.mocked(lerDuracao).mockResolvedValue(185)
    vi.mocked(publicarMusica).mockResolvedValue(detalhe({ id: 42 }))
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await screen.findByText(/concluído em/)
    await escreverLetra('xis ipsilon')
    expect(await screen.findByText('A letra vai sem tempo: o modelo não reconheceu as palavras dela.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    await waitFor(() => expect(publicarMusica).toHaveBeenCalled())
    expect(vi.mocked(publicarMusica).mock.calls[0][0].letraSincronizada).toBeUndefined()
  })

  it('edicaoSemAudioNovoAnalisaPelaMusica', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockReturnValue(new Promise(() => {}))
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    abrir('/musica/7/editar')
    await screen.findByDisplayValue('Maré de Março')
    const botao = await screen.findByRole('button', { name: 'Analisar o áudio guardado' })
    expect(screen.getByText('O modelo ouve a música já publicada e encontra o tempo de cada palavra.')).toBeInTheDocument()
    expect(criarAnalise).not.toHaveBeenCalled()
    await userEvent.click(botao)
    await waitFor(() => expect(criarAnalise).toHaveBeenCalledWith({ musicaId: 7 }))
  })

  it('edicaoComAudioNovoAnalisaSozinha', async () => {
    vi.mocked(analiseDisponivel).mockResolvedValue(true)
    vi.mocked(criarAnalise).mockReturnValue(new Promise(() => {}))
    vi.mocked(obterMusica).mockResolvedValue(detalhe())
    abrir('/musica/7/editar')
    await screen.findByRole('button', { name: 'Analisar o áudio guardado' })
    const audio = mp3()
    fireEvent.change(screen.getByLabelText('Trocar o áudio'), { target: { files: [audio] } })
    await waitFor(() => expect(criarAnalise).toHaveBeenCalledWith({ audio }))
    expect(criarAnalise).not.toHaveBeenCalledWith({ musicaId: 7 })
    expect(screen.queryByRole('button', { name: 'Analisar o áudio guardado' })).not.toBeInTheDocument()
  })

  it('erro do servidor em letra aparece no campo', async () => {
    vi.mocked(lerDuracao).mockResolvedValue(185)
    vi.mocked(publicarMusica).mockRejectedValue(
      new ErroApi(400, 'Dados inválidos.', { letra: 'Os tempos da letra não conferem com o texto.' }),
    )
    abrir('/publicar')
    await userEvent.type(await screen.findByLabelText('Título'), 'Minha faixa')
    fireEvent.change(screen.getByLabelText('Arquivo de áudio'), { target: { files: [mp3()] } })
    await userEvent.click(screen.getByRole('button', { name: 'Publicar música' }))
    expect(await screen.findByText('Os tempos da letra não conferem com o texto.')).toBeInTheDocument()
  })
})
