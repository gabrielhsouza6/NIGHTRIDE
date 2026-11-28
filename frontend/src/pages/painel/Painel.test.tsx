import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { apagarMusica } from '../../api/musicas'
import { definirNoPainel, obterPainel } from '../../api/painel'
import type { PainelMusica, PainelResponse } from '../../api/tipos'
import Painel from './Painel'

vi.mock('../../api/musicas', async (importar) => ({
  ...(await importar<typeof import('../../api/musicas')>()),
  apagarMusica: vi.fn(),
}))

vi.mock('../../api/painel', async (importar) => ({
  ...(await importar<typeof import('../../api/painel')>()),
  obterPainel: vi.fn(),
  definirNoPainel: vi.fn(),
}))

function musica(id: number, titulo: string, extra: Partial<PainelMusica> = {}): PainelMusica {
  return { id, titulo, noPainel: true, reproducoes: 0, minutosOuvidos: 0, favoritos: 0, emPlaylists: 0, publicadaEm: '2026-11-01', ...extra }
}

function resposta(musicas: PainelMusica[], extra: Partial<PainelResponse> = {}): PainelResponse {
  const dias = Array.from({ length: 30 }, (_, i) => ({ data: `2026-10-${String(i + 1).padStart(2, '0')}`, total: i === 4 ? 9 : 1 }))
  return { totalReproducoes: 1234, minutosOuvidos: 56, totalFavoritos: 7, totalEmPlaylists: 8, reproducoesPorDia: dias, musicas, ...extra }
}

function abrir() {
  render(
    <MemoryRouter>
      <Painel />
    </MemoryRouter>,
  )
}

const TITULOS = ['Aurora', 'Breu', 'Cais']
function ordemDosTitulos() {
  return screen
    .getAllByRole('link')
    .map((l) => l.textContent ?? '')
    .filter((t) => TITULOS.includes(t))
}

describe('Painel', () => {
  beforeEach(() => {
    vi.mocked(obterPainel).mockReset()
    vi.mocked(definirNoPainel).mockReset()
    vi.mocked(apagarMusica).mockReset()
  })

  it('mostra os quatro números com rótulos e a nota dos minutos', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    abrir()
    const lista = await screen.findByRole('list', { name: 'Totais' })
    const itens = within(lista).getAllByRole('listitem')
    expect(itens).toHaveLength(4)
    expect(itens[0]).toHaveTextContent('Reproduções')
    expect(itens[0]).toHaveTextContent('1.234')
    expect(itens[1]).toHaveTextContent('Minutos ouvidos')
    expect(itens[1]).toHaveTextContent('56')
    expect(itens[2]).toHaveTextContent('Favoritos')
    expect(itens[3]).toHaveTextContent('Em playlists')
    expect(screen.getByText('Minutos contados desde 25/11/2026')).toBeInTheDocument()
  })

  it('descreve o gráfico com o total e o pico', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    abrir()
    const grafico = await screen.findByRole('img', { name: /nos últimos 30 dias/ })
    expect(grafico).toHaveAccessibleName(/38 no total/)
    expect(grafico).toHaveAccessibleName(/pico de 9 em 05\/10/)
  })

  it('mostra uma linha por música com o checkbox conforme noPainel', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora'), musica(2, 'Breu', { noPainel: false })]))
    abrir()
    const caixas = await screen.findAllByRole('checkbox', { name: 'Contar no painel' })
    expect(caixas).toHaveLength(2)
    expect(caixas[0]).toBeChecked()
    expect(caixas[1]).not.toBeChecked()
    expect(screen.getByRole('link', { name: 'Aurora' })).toHaveAttribute('href', '/musica/1')
  })

  it('desmarcar chama a API e recarrega o painel', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    vi.mocked(definirNoPainel).mockResolvedValue()
    abrir()
    const caixa = await screen.findByRole('checkbox', { name: 'Contar no painel' })
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora', { noPainel: false })], { totalReproducoes: 10 }))
    await userEvent.click(caixa)
    expect(definirNoPainel).toHaveBeenCalledWith(1, false)
    await waitFor(() => expect(obterPainel).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Contar no painel' })).not.toBeChecked())
  })

  it('depois de salvar recarrega o painel, mantém o foco na caixa e trava cliques repetidos', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    let concluir: () => void = () => {}
    vi.mocked(definirNoPainel).mockImplementation(() => new Promise<void>((r) => (concluir = r)))
    abrir()
    const caixa = await screen.findByRole('checkbox', { name: 'Contar no painel' })
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora', { noPainel: false })]))
    await userEvent.click(caixa)
    expect(caixa).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(caixa)
    expect(definirNoPainel).toHaveBeenCalledTimes(1)
    concluir()
    await waitFor(() => expect(obterPainel).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(caixa).not.toHaveAttribute('aria-disabled'))
    expect(caixa).not.toBeChecked()
    expect(caixa).toHaveFocus()
  })

  it('erro ao salvar reverte o checkbox e avisa', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    vi.mocked(definirNoPainel).mockRejectedValue(new ErroApi(500, 'Algo deu errado. Tente de novo.'))
    abrir()
    const caixa = await screen.findByRole('checkbox', { name: 'Contar no painel' })
    await userEvent.click(caixa)
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível atualizar a música')
    expect(screen.getByRole('checkbox', { name: 'Contar no painel' })).toBeChecked()
    expect(obterPainel).toHaveBeenCalledTimes(1)
  })

  it('ordena pelo cabeçalho Reproduções e alterna aria-sort', async () => {
    vi.mocked(obterPainel).mockResolvedValue(
      resposta([musica(1, 'Aurora', { reproducoes: 5 }), musica(2, 'Breu', { reproducoes: 50 }), musica(3, 'Cais', { reproducoes: 20 })]),
    )
    abrir()
    const botao = await screen.findByRole('button', { name: 'Reproduções' })
    const coluna = botao.closest('th')!
    expect(coluna).not.toHaveAttribute('aria-sort', 'descending')
    await userEvent.click(botao)
    expect(coluna).toHaveAttribute('aria-sort', 'descending')
    expect(ordemDosTitulos()).toEqual(['Breu', 'Cais', 'Aurora'])
    await userEvent.click(botao)
    expect(coluna).toHaveAttribute('aria-sort', 'ascending')
    expect(ordemDosTitulos()).toEqual(['Aurora', 'Cais', 'Breu'])
  })

  it('sem músicas publicadas mostra o vazio com link para publicar', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([]))
    abrir()
    expect(await screen.findByText('Você ainda não publicou músicas.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Publicar música' })).toHaveAttribute('href', '/publicar')
  })

  it('com todas as músicas fora do painel avisa e mantém a tabela', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora', { noPainel: false })]))
    abrir()
    expect(await screen.findByText('Nenhuma música está contando no painel.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Contar no painel' })).not.toBeChecked()
  })

  it('erro na carga mostra um alerta com a mensagem', async () => {
    vi.mocked(obterPainel).mockRejectedValue(new ErroApi(500, 'Algo deu errado. Tente de novo.'))
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo.')
  })

  it('"Publicada em" usa o dia de Brasília para um instante em UTC', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora', { publicadaEm: '2026-11-26T01:30:00Z' })]))
    abrir()
    expect(await screen.findByText('Publicada em 25/11/2026')).toBeInTheDocument()
  })

  it('a tabela mantém a semântica de tabela com papéis explícitos', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    abrir()
    const tabela = await screen.findByRole('table', { name: /Suas músicas publicadas/ })
    expect(within(tabela).getAllByRole('columnheader')).toHaveLength(7)
    expect(within(tabela).getByRole('rowheader')).toHaveTextContent('Aurora')
    expect(within(tabela).getAllByRole('cell').length).toBeGreaterThan(0)
  })

  it('cada música tem um link Editar para a tela de edição', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora'), musica(2, 'Breu')]))
    abrir()
    expect(await screen.findByRole('link', { name: 'Editar Aurora' })).toHaveAttribute('href', '/musica/1/editar')
    expect(screen.getByRole('link', { name: 'Editar Breu' })).toHaveAttribute('href', '/musica/2/editar')
    expect(screen.getByRole('columnheader', { name: 'Ações' })).toBeInTheDocument()
  })

  it('o link Editar acompanha a música depois de ordenar', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora', { reproducoes: 1 }), musica(2, 'Breu', { reproducoes: 9 })]))
    abrir()
    await screen.findByRole('link', { name: 'Editar Aurora' })
    await userEvent.click(screen.getByRole('button', { name: 'Reproduções' }))
    const tabela = screen.getByRole('table', { name: /Suas músicas publicadas/ })
    const linhas = within(tabela).getAllByRole('row').slice(1)
    expect(within(linhas[0]).getByRole('rowheader')).toHaveTextContent('Breu')
    for (const [id, titulo] of [[1, 'Aurora'], [2, 'Breu']] as const) {
      const linha = linhas.find((l) => within(l).getByRole('rowheader').textContent?.includes(titulo))!
      expect(within(linha).getByRole('link', { name: `Editar ${titulo}` })).toHaveAttribute('href', `/musica/${id}/editar`)
    }
  })

  it('com músicas, mostra Publicar música no topo', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    abrir()
    await screen.findByRole('table', { name: /Suas músicas publicadas/ })
    expect(screen.getByRole('link', { name: 'Publicar música' })).toHaveAttribute('href', '/publicar')
  })

  it('cada música tem um botão Apagar', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora'), musica(2, 'Breu')]))
    abrir()
    expect(await screen.findByRole('button', { name: 'Apagar Aurora' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apagar Breu' })).toBeInTheDocument()
  })

  it('apagar pede confirmação e Cancelar não apaga e devolve o foco', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Aurora' }))
    const janela = screen.getByRole('dialog', { name: 'Apagar música' })
    expect(janela).toHaveTextContent('Apagar “Aurora”? Isso tira a música de todas as playlists.')
    expect(within(janela).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(apagarMusica).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Apagar Aurora' })).toHaveFocus()
    expect(screen.getByRole('link', { name: 'Editar Aurora' })).toBeInTheDocument()
  })

  it('apagar confirmado tira a música, recarrega os números e avisa', async () => {
    vi.mocked(obterPainel)
      .mockResolvedValueOnce(resposta([musica(1, 'Aurora'), musica(2, 'Breu')]))
      .mockResolvedValueOnce(resposta([musica(2, 'Breu')], { totalReproducoes: 5 }))
    vi.mocked(apagarMusica).mockResolvedValue(undefined)
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Aurora' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    expect(apagarMusica).toHaveBeenCalledWith(1)
    expect(await screen.findByRole('status')).toHaveTextContent('“Aurora” foi apagada.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Editar Aurora' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Editar Breu' })).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Totais' })).getAllByRole('listitem')[0]).toHaveTextContent('5'))
    expect(obterPainel).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('heading', { name: 'Suas músicas' })).toHaveFocus()
  })

  it('apagar a última música mostra o estado vazio', async () => {
    vi.mocked(obterPainel)
      .mockResolvedValueOnce(resposta([musica(1, 'Aurora')]))
      .mockResolvedValueOnce(resposta([]))
    vi.mocked(apagarMusica).mockResolvedValue(undefined)
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Aurora' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    expect(await screen.findByText('Você ainda não publicou músicas.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('“Aurora” foi apagada.')
    expect(screen.getByRole('heading', { name: 'Painel', level: 1 })).toHaveFocus()
  })

  it('erro ao apagar mantém a janela com a mensagem e a música', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    vi.mocked(apagarMusica).mockRejectedValue(new ErroApi(500, 'O servidor falhou.'))
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Aurora' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    const janela = screen.getByRole('dialog', { name: 'Apagar música' })
    expect(await within(janela).findByRole('alert')).toHaveTextContent('O servidor falhou.')
    expect(screen.getByRole('link', { name: 'Editar Aurora' })).toBeInTheDocument()
    expect(obterPainel).toHaveBeenCalledTimes(1)
  })

  it('recarga falha depois de apagar: música sai e aviso aparece', async () => {
    vi.mocked(obterPainel)
      .mockResolvedValueOnce(resposta([musica(1, 'Aurora'), musica(2, 'Breu')]))
      .mockRejectedValueOnce(new ErroApi(500, 'x'))
    vi.mocked(apagarMusica).mockResolvedValue(undefined)
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Aurora' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    expect(await screen.findByText('A música foi apagada, mas não deu para recarregar os números. Recarregue a página.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Editar Aurora' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Editar Breu' })).toBeInTheDocument()
  })

  it('durante o pedido, Escape e clique no fundo não fecham a janela', async () => {
    vi.mocked(obterPainel).mockResolvedValue(resposta([musica(1, 'Aurora')]))
    let falhar: (e: unknown) => void = () => {}
    vi.mocked(apagarMusica).mockReturnValue(new Promise((_, rejeitar) => (falhar = rejeitar)))
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Aurora' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    const janela = screen.getByRole('dialog', { name: 'Apagar música' })
    expect(within(janela).getByRole('button', { name: 'Apagando…' })).toBeInTheDocument()
    const escape = new Event('cancel', { cancelable: true })
    fireEvent(janela, escape)
    expect(escape.defaultPrevented).toBe(true)
    fireEvent.mouseDown(janela)
    fireEvent.click(janela)
    expect(screen.getByRole('dialog', { name: 'Apagar música' })).toBeInTheDocument()
    falhar(new ErroApi(500, 'O servidor falhou.'))
    expect(await within(janela).findByRole('alert')).toHaveTextContent('O servidor falhou.')
  })

  it('a recarga atrasada do Contar no painel não traz de volta a música apagada', async () => {
    let atrasada: (r: PainelResponse) => void = () => {}
    vi.mocked(obterPainel)
      .mockResolvedValueOnce(resposta([musica(1, 'Aurora'), musica(2, 'Breu')]))
      .mockReturnValueOnce(new Promise((ok) => (atrasada = ok)))
      .mockResolvedValueOnce(resposta([musica(2, 'Breu')]))
    vi.mocked(definirNoPainel).mockResolvedValue(undefined)
    vi.mocked(apagarMusica).mockResolvedValue(undefined)
    abrir()
    const tabela = await screen.findByRole('table', { name: /Suas músicas publicadas/ })
    await userEvent.click(within(tabela).getAllByRole('checkbox')[1])
    await userEvent.click(screen.getByRole('button', { name: 'Apagar Aurora' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }))
    await screen.findByText('“Aurora” foi apagada.')
    await waitFor(() => expect(obterPainel).toHaveBeenCalledTimes(3))
    atrasada(resposta([musica(1, 'Aurora'), musica(2, 'Breu', { noPainel: false })]))
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByRole('link', { name: 'Editar Aurora' })).not.toBeInTheDocument()
  })
})
