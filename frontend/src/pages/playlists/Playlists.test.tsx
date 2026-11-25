/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { criarPlaylist, minhasPlaylists, playlistsFavoritas } from '../../api/playlists'
import Playlists from './Playlists'

vi.mock('../../api/playlists', () => ({ minhasPlaylists: vi.fn(), criarPlaylist: vi.fn(), playlistsFavoritas: vi.fn() }))

// O vitest não processa CSS; o texto do arquivo é lido direto para conferir que o nome não é cortado.
const estiloItem = readFileSync('src/components/ItemPlaylist.module.css', 'utf-8')

function Endereco() {
  const { pathname, search } = useLocation()
  return <output data-testid="endereco">{pathname + search}</output>
}

function abrir(inicial = '/playlists') {
  render(
    <MemoryRouter initialEntries={[inicial]}>
      <Playlists />
      <Endereco />
    </MemoryRouter>,
  )
}

describe('Playlists', () => {
  beforeEach(() => {
    vi.mocked(minhasPlaylists).mockReset()
    vi.mocked(criarPlaylist).mockReset()
    vi.mocked(playlistsFavoritas).mockReset().mockResolvedValue([])
  })

  it('erro 500 na carga mostra a mensagem num alerta e não mostra o estado vazio', async () => {
    vi.mocked(minhasPlaylists).mockRejectedValue(new ErroApi(500, 'Algo deu errado. Tente de novo.'))
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo.')
    expect(screen.queryByText(/Você ainda não tem playlists/)).not.toBeInTheDocument()
  })

  it('vazioSemPlaylists: lista vazia mostra o estado vazio', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    expect(await screen.findByText('Você ainda não tem playlists.')).toBeInTheDocument()
  })

  it('mostra a seção "Favoritas" com as favoritas de outros donos', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([
      { id: 1, nome: 'Estrada', publica: false, donoUsername: 'eu', totalMusicas: 2 },
    ])
    vi.mocked(playlistsFavoritas).mockResolvedValue([
      { id: 9, nome: 'Madrugada', publica: true, donoUsername: 'bia', totalMusicas: 1 },
    ])
    abrir()
    expect(await screen.findByRole('heading', { name: 'Favoritas' })).toBeInTheDocument()
    const link = await screen.findByRole('link', { name: /Madrugada/ })
    expect(link).toHaveAttribute('href', '/playlist/9')
    expect(link).toHaveTextContent('de @bia · 1 música')
  })

  it('sem favoritas mostra o aviso e o link para buscar playlists', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    expect(await screen.findByText('Você ainda não favoritou playlists.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buscar playlists' })).toHaveAttribute('href', '/buscar?aba=playlists')
  })

  it('erro nas favoritas não esconde as suas playlists', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([
      { id: 1, nome: 'Estrada', publica: false, donoUsername: 'eu', totalMusicas: 2 },
    ])
    vi.mocked(playlistsFavoritas).mockRejectedValue(new ErroApi(500, 'Algo deu errado. Tente de novo.'))
    abrir()
    expect(await screen.findByRole('link', { name: /Estrada/ })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado. Tente de novo.')
  })

  it('erro nas suas playlists não esconde as favoritas', async () => {
    vi.mocked(minhasPlaylists).mockRejectedValue(new ErroApi(500, 'Falhou aqui.'))
    vi.mocked(playlistsFavoritas).mockResolvedValue([
      { id: 9, nome: 'Madrugada', publica: true, donoUsername: 'bia', totalMusicas: 3 },
    ])
    abrir()
    expect(await screen.findByRole('link', { name: /Madrugada/ })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Falhou aqui.')
  })

  it('naoTemSubtituloSuasPlaylists: só o h1 e "Favoritas"', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    expect(await screen.findByRole('heading', { level: 1, name: 'Playlists' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Suas playlists' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Favoritas' })).toBeInTheDocument()
  })

  it('formularioFechadoAteClicar: botão no mesmo cabeçalho do h1, sem campo', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    const botao = await screen.findByRole('button', { name: 'Criar playlist' })
    expect(botao).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('Nome da playlist')).not.toBeInTheDocument()
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.parentElement).toBe(botao.parentElement)
  })

  it('clicarAbreComFocoNoCampo', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Criar playlist' }))
    expect(screen.getByLabelText('Nome da playlist')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Criar playlist' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('escECancelarFechamEDevolvemFoco: limpa o campo', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    const botao = await screen.findByRole('button', { name: 'Criar playlist' })
    await userEvent.click(botao)
    await userEvent.type(screen.getByLabelText('Nome da playlist'), 'Rascunho{Escape}')
    expect(screen.queryByLabelText('Nome da playlist')).not.toBeInTheDocument()
    expect(botao).toHaveFocus()
    await userEvent.click(botao)
    expect(screen.getByLabelText('Nome da playlist')).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByLabelText('Nome da playlist')).not.toBeInTheDocument()
    expect(botao).toHaveFocus()
  })

  it('criarFechaPoeNoTopoEDevolveFoco', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([{ id: 1, nome: 'Estrada', publica: false, donoUsername: 'eu', totalMusicas: 2 }])
    vi.mocked(criarPlaylist).mockResolvedValue({
      id: 5,
      nome: 'Nova',
      publica: false,
      dono: { username: 'eu' },
      itens: [],
    } as unknown as Awaited<ReturnType<typeof criarPlaylist>>)
    abrir()
    const botao = await screen.findByRole('button', { name: 'Criar playlist' })
    await userEvent.click(botao)
    await userEvent.type(screen.getByLabelText('Nome da playlist'), 'Nova')
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    await waitFor(() => expect(screen.queryByLabelText('Nome da playlist')).not.toBeInTheDocument())
    const links = screen.getAllByRole('link', { name: /Nova|Estrada/ })
    expect(links[0]).toHaveTextContent('Nova')
    expect(botao).toHaveFocus()
  })

  it('nomeVazioMantemAberto: nome vazio e erro da API', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    vi.mocked(criarPlaylist).mockRejectedValue(new ErroApi(409, 'Você já tem uma playlist com esse nome.'))
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Criar playlist' }))
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(screen.getByText('Dê um nome à playlist.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nome da playlist')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nome da playlist'), 'Repetida')
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Você já tem uma playlist com esse nome.')
    expect(screen.getByLabelText('Nome da playlist')).toBeInTheDocument()
  })

  it('novaNoEnderecoAbreFormulario: abre com foco e limpa o endereço ao cancelar', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir('/playlists?nova=1')
    expect(await screen.findByLabelText('Nome da playlist')).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByTestId('endereco')).toHaveTextContent(/^\/playlists$/)
  })

  it('as duas listas usam o mesmo item e dizem a meta de cada contexto', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([{ id: 1, nome: 'Estrada', publica: false, donoUsername: 'eu', totalMusicas: 2 }])
    vi.mocked(playlistsFavoritas).mockResolvedValue([{ id: 9, nome: 'Madrugada', publica: true, donoUsername: 'bia', totalMusicas: 1 }])
    abrir()
    const minha = await screen.findByRole('link', { name: /Estrada/ })
    const favorita = await screen.findByRole('link', { name: /Madrugada/ })
    expect(minha).toHaveTextContent('Privada · 2 músicas')
    expect(favorita).toHaveTextContent('de @bia · 1 música')
    expect(minha.className).toBe(favorita.className)
  })

  it('o estilo do item não corta o nome com reticências nem com nowrap', () => {
    expect(estiloItem).not.toMatch(/nowrap|ellipsis/)
    expect(estiloItem).toMatch(/overflow-wrap:\s*anywhere/)
  })
})
