import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { definirNoPainel, obterPainel } from '../../api/painel'
import type { PainelMusica, PainelResponse } from '../../api/tipos'
import Painel from './Painel'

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
    expect(within(tabela).getAllByRole('columnheader')).toHaveLength(6)
    expect(within(tabela).getByRole('rowheader')).toHaveTextContent('Aurora')
    expect(within(tabela).getAllByRole('cell').length).toBeGreaterThan(0)
  })
})
