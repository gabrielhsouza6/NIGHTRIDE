import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { PlaylistItemResponse } from '../api/tipos'
import LinhaParadas from './LinhaParadas'

function item(itemId: number, musicaId: number, titulo: string): PlaylistItemResponse {
  return {
    itemId,
    posicao: itemId - 1,
    musica: {
      id: musicaId,
      titulo,
      artista: 'Banda',
      genero: 'POP',
      duracaoSegundos: 120,
      capaUrl: null,
      origem: 'PUBLICADA',
      favorita: null,
    },
  }
}

const itens = [item(1, 10, 'Sal da Tarde'), item(2, 11, 'Ladeira'), item(3, 12, 'Fim de Feira')]

function montar(props: Partial<ComponentProps<typeof LinhaParadas>> = {}) {
  return render(
    <MemoryRouter>
      <LinhaParadas itens={itens} atualId={null} editavel={false} {...props} />
    </MemoryRouter>,
  )
}

describe('LinhaParadas', () => {
  it('marca só a parada atual com aria-current', () => {
    montar({ atualId: 11 })
    const atuais = document.querySelectorAll('[aria-current="true"]')
    expect(atuais).toHaveLength(1)
    expect(atuais[0]).toHaveTextContent('Ladeira')
  })

  it('"Descer" no primeiro chama aoMover(0, 1)', () => {
    const aoMover = vi.fn()
    montar({ editavel: true, aoMover })
    fireEvent.click(screen.getByRole('button', { name: 'Descer Sal da Tarde' }))
    expect(aoMover).toHaveBeenCalledWith(0, 1)
  })

  it('"Subir" no primeiro fica desabilitado e não move', () => {
    const aoMover = vi.fn()
    montar({ editavel: true, aoMover })
    const subir = screen.getByRole('button', { name: 'Subir Sal da Tarde' })
    expect(subir).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(subir)
    expect(aoMover).not.toHaveBeenCalled()
  })

  it('"Remover" chama aoRemover com o item', () => {
    const aoRemover = vi.fn()
    montar({ editavel: true, aoRemover })
    fireEvent.click(screen.getByRole('button', { name: 'Remover Ladeira' }))
    expect(aoRemover).toHaveBeenCalledWith(itens[1])
  })

  it('sem editavel não mostra botões de edição', () => {
    montar()
    expect(screen.queryByRole('button', { name: /Subir|Descer|Remover/ })).not.toBeInTheDocument()
  })

  it('arrastar um item sobre outro chama aoMover', () => {
    const aoMover = vi.fn()
    montar({ editavel: true, aoMover })
    const linhas = screen.getAllByRole('listitem')
    fireEvent.dragStart(linhas[0])
    fireEvent.dragOver(linhas[2])
    fireEvent.drop(linhas[2])
    expect(aoMover).toHaveBeenCalledWith(0, 2)
  })

  it('tocar uma parada chama aoTocar com o item', () => {
    const aoTocar = vi.fn()
    montar({ aoTocar })
    fireEvent.click(screen.getByRole('button', { name: 'Tocar Ladeira' }))
    expect(aoTocar).toHaveBeenCalledWith(itens[1])
  })
})
