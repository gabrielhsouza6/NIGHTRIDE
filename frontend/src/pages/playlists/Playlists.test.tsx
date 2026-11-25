/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../api/cliente'
import { criarPlaylist, minhasPlaylists, playlistsFavoritas } from '../../api/playlists'
import Playlists from './Playlists'

vi.mock('../../api/playlists', () => ({ minhasPlaylists: vi.fn(), criarPlaylist: vi.fn(), playlistsFavoritas: vi.fn() }))

// O vitest não processa CSS; o texto do arquivo é lido direto para conferir que o nome não é cortado.
const estiloItem = readFileSync('src/components/ItemPlaylist.module.css', 'utf-8')

function abrir() {
  render(
    <MemoryRouter>
      <Playlists />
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
    expect(screen.queryByText(/Nenhuma playlist ainda/)).not.toBeInTheDocument()
  })

  it('lista vazia mostra o estado vazio', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    expect(await screen.findByText('Nenhuma playlist ainda. Dê um nome acima para criar a primeira.')).toBeInTheDocument()
  })

  it('mostra as seções "Suas playlists" e "Favoritas" com as favoritas de outros donos', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([
      { id: 1, nome: 'Estrada', publica: false, donoUsername: 'eu', totalMusicas: 2 },
    ])
    vi.mocked(playlistsFavoritas).mockResolvedValue([
      { id: 9, nome: 'Madrugada', publica: true, donoUsername: 'bia', totalMusicas: 1 },
    ])
    abrir()
    expect(await screen.findByRole('heading', { name: 'Suas playlists' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Favoritas' })).toBeInTheDocument()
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

  it('"Criar playlist" fica dentro da seção "Suas playlists", logo abaixo do título', async () => {
    vi.mocked(minhasPlaylists).mockResolvedValue([])
    abrir()
    const titulo = await screen.findByRole('heading', { name: 'Suas playlists' })
    const formulario = screen.getByRole('button', { name: 'Criar playlist' }).closest('form')!
    expect(titulo.nextElementSibling).toBe(formulario)
    const favoritas = screen.getByRole('heading', { name: 'Favoritas' })
    expect(formulario.compareDocumentPosition(favoritas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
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
