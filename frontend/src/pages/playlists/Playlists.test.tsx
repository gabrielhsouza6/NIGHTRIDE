/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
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

function Estado() {
  const { state } = useLocation()
  return <output data-testid="estado">{JSON.stringify(state)}</output>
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

  it('sem formulário em linha: o botão fica no cabeçalho do h1 e a janela começa fechada', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    const botao = await screen.findByRole('button', { name: 'Criar playlist' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Nome da playlist')).not.toBeInTheDocument()
    expect(document.querySelector('form')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).parentElement).toBe(botao.parentElement)
  })

  it('clicar abre a janela "Nova playlist" com foco no campo', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Criar playlist' }))
    const janela = screen.getByRole('dialog', { name: 'Nova playlist' })
    expect(within(janela).getByRole('heading', { level: 2, name: 'Nova playlist' })).toBeInTheDocument()
    expect(within(janela).getByLabelText('Nome da playlist')).toHaveFocus()
    expect(within(janela).getByLabelText('Nome da playlist')).toHaveAttribute('maxlength', '80')
  })

  it('Cancelar fecha, limpa o campo e devolve o foco ao botão', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    const botao = await screen.findByRole('button', { name: 'Criar playlist' })
    await userEvent.click(botao)
    await userEvent.type(screen.getByLabelText('Nome da playlist'), 'Rascunho')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(botao).toHaveFocus()
    await userEvent.click(botao)
    expect(screen.getByLabelText('Nome da playlist')).toHaveValue('')
  })

  it('Esc fecha e devolve o foco ao botão', async () => {
    // jsdom não implementa o Escape nativo do <dialog>: imitamos o que o navegador faz (close()).
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') document.querySelector('dialog')?.close()
    }
    document.addEventListener('keydown', aoTeclar)
    try {
      vi.mocked(minhasPlaylists).mockResolvedValue([])
      abrir()
      const botao = await screen.findByRole('button', { name: 'Criar playlist' })
      await userEvent.click(botao)
      await userEvent.type(screen.getByLabelText('Nome da playlist'), 'Rascunho{Escape}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(botao).toHaveFocus()
    } finally {
      document.removeEventListener('keydown', aoTeclar)
    }
  })

  it('clicar no fundo fecha; clicar dentro da caixa não', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    const botao = await screen.findByRole('button', { name: 'Criar playlist' })
    await userEvent.click(botao)
    await userEvent.click(screen.getByRole('heading', { name: 'Nova playlist' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('dialog'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(botao).toHaveFocus()
  })

  it('arrastar de dentro da caixa até o fundo não fecha; apertar e soltar no fundo fecha', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Criar playlist' }))
    const janela = screen.getByRole('dialog')
    // o clique termina no fundo (alvo = dialog), mas começou no campo
    fireEvent.mouseDown(screen.getByLabelText('Nome da playlist'))
    fireEvent.click(janela)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.mouseDown(janela)
    fireEvent.click(janela)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('criar fecha, põe a nova no topo e devolve o foco ao botão', async () => {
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
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const links = screen.getAllByRole('link', { name: /Nova|Estrada/ })
    expect(links[0]).toHaveTextContent('Nova')
    expect(botao).toHaveFocus()
  })

  it('nome vazio e erro da API mantêm a janela aberta com a mensagem', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    vi.mocked(criarPlaylist).mockRejectedValue(new ErroApi(409, 'Você já tem uma playlist com esse nome.'))
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Criar playlist' }))
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(screen.getByText('Dê um nome à playlist.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nome da playlist'), 'Repetida')
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Você já tem uma playlist com esse nome.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('/playlists?nova=1 abre a janela com foco no campo e limpa o endereço ao fechar', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir('/playlists?nova=1')
    expect(await screen.findByLabelText('Nome da playlist')).toHaveFocus()
    expect(screen.getByRole('dialog', { name: 'Nova playlist' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByTestId('endereco')).toHaveTextContent(/^\/playlists$/)
    expect(screen.getByRole('button', { name: 'Criar playlist' })).toHaveFocus()
  })

  it('os links das duas listas levam o state {de: "playlists"}', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([{ id: 1, nome: 'Estrada', publica: false, donoUsername: 'eu', totalMusicas: 2 }])
    vi.mocked(playlistsFavoritas).mockResolvedValue([{ id: 9, nome: 'Madrugada', publica: true, donoUsername: 'bia', totalMusicas: 1 }])
    render(
      <MemoryRouter initialEntries={['/playlists']}>
        <Routes>
          <Route path="/playlists" element={<Playlists />} />
          <Route path="/playlist/:id" element={<Estado />} />
        </Routes>
      </MemoryRouter>,
    )
    await userEvent.click(await screen.findByRole('link', { name: /Madrugada/ }))
    expect(await screen.findByTestId('estado')).toHaveTextContent('{"de":"playlists"}')
    cleanup()
    render(
      <MemoryRouter initialEntries={['/playlists']}>
        <Routes>
          <Route path="/playlists" element={<Playlists />} />
          <Route path="/playlist/:id" element={<Estado />} />
        </Routes>
      </MemoryRouter>,
    )
    await userEvent.click(await screen.findByRole('link', { name: /Estrada/ }))
    expect(await screen.findByTestId('estado')).toHaveTextContent('{"de":"playlists"}')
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
