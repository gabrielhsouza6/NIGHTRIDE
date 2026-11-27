import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import ModoModelo from './ModoModelo'
import type { EstadoUi } from './useAnalise'

const ouvidas = [
  { texto: 'segue', inicio: 12.4, fim: 12.9 },
  { texto: 'ônibus', inicio: 13, fim: 13.5 },
  { texto: 'da', inicio: 13.6, fim: 13.8 },
  { texto: 'noite', inicio: 15.5, fim: 16 },
]

function montar(analise: EstadoUi, letra = '', extra: Partial<Parameters<typeof ModoModelo>[0]> = {}) {
  const props = {
    analise,
    letra,
    onLetra: vi.fn(),
    onTentarDeNovo: vi.fn(),
    onAjustarAMao: vi.fn(),
    ...extra,
  }
  render(<ModoModelo {...props} />)
  return props
}

describe('ModoModelo', () => {
  it('sem áudio pede para escolher o áudio', () => {
    montar({ fase: 'sem-audio' })
    expect(screen.getByText('Escolha o áudio acima para o modelo ouvir a música.')).toBeInTheDocument()
    expect(screen.getByLabelText('Letra')).toBeInTheDocument()
  })

  it('na fila mostra as três etapas e a posição', () => {
    montar({ fase: 'na-fila', posicao: 1 })
    expect(screen.getByText('Enviando o áudio para análise')).toBeInTheDocument()
    expect(screen.getByText('Ouvindo a música')).toBeInTheDocument()
    expect(screen.getByText('Alinhando a sua letra')).toBeInTheDocument()
    expect(screen.getByText('Na fila, 1 análise antes da sua')).toBeInTheDocument()
  })

  it('ouvindo mostra porcentagem, tempo e as palavras ouvidas escondidas do leitor de tela', () => {
    montar({ fase: 'ouvindo', progresso: 0.37, segundos: 72, duracao: 185, palavras: ouvidas })
    expect(screen.getByText('37%')).toBeInTheDocument()
    expect(screen.getByText('1:12 de 3:05')).toBeInTheDocument()
    const faixa = screen.getByText('O que o modelo está ouvindo').parentElement!.querySelector('[aria-hidden="true"]')
    expect(faixa).toHaveTextContent('segue')
    expect(faixa).toHaveTextContent('noite')
  })

  it('pronta com letra mostra o resumo, a legenda e ajusta à mão com os versos alinhados', async () => {
    const onAjustarAMao = vi.fn()
    montar({ fase: 'pronta', palavras: ouvidas, segundosGastos: 52 }, 'Segue, ônibus da noite\nxis', {
      onAjustarAMao,
    })
    expect(screen.getByText('4 de 5')).toBeInTheDocument()
    expect(screen.getByText(/palavras casaram com o que o modelo ouviu; 1 ficou com tempo estimado\./)).toBeInTheDocument()
    expect(screen.getByText('tempo estimado')).toBeInTheDocument()

    expect(screen.getByText('xis')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar à mão' }))
    const versos = onAjustarAMao.mock.calls[0][0]
    expect(versos).toHaveLength(2)
    expect(versos[0].map((p: { texto: string }) => p.texto)).toEqual(['Segue,', 'ônibus', 'da', 'noite'])
  })

  it('pronta com o campo vazio sugere a letra ouvida e quebra nas pausas', async () => {
    const { onLetra } = montar({ fase: 'pronta', palavras: ouvidas, segundosGastos: 52 })
    expect(screen.getByText(/O campo está vazio/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Usar a letra ouvida' }))
    expect(onLetra).toHaveBeenCalledWith('segue ônibus da\nnoite')
  })

  it('erro mostra a mensagem e tenta de novo', async () => {
    const { onTentarDeNovo } = montar({ fase: 'erro', mensagem: 'O modelo não respondeu.' })
    expect(screen.getByText('O modelo não respondeu.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(onTentarDeNovo).toHaveBeenCalled()
  })

  it('alinha ao vivo enquanto a letra muda', async () => {
    function Pai() {
      const [letra, setLetra] = useState('')
      return (
        <ModoModelo
          analise={{ fase: 'pronta', palavras: ouvidas, segundosGastos: 1 }}
          letra={letra}
          onLetra={setLetra}
          onTentarDeNovo={() => {}}
          onAjustarAMao={() => {}}
        />
      )
    }
    render(<Pai />)
    await userEvent.type(screen.getByLabelText('Letra'), 'noite')
    expect(screen.getByText('1 de 1')).toBeInTheDocument()
    expect(screen.getAllByText('0:15.5')).toHaveLength(2) // na faixa do que foi ouvido e no bloquinho da palavra

  })

  it('sem análise pronta o campo de tempos espera o modelo', () => {
    montar({ fase: 'enviando', bytes: 2_400_000 }, 'a')
    expect(screen.getByText('Aparece quando o modelo terminar de ouvir.')).toBeInTheDocument()
  })

  it('a região viva anuncia a etapa, nunca a porcentagem nem o relógio', () => {
    montar({ fase: 'ouvindo', progresso: 0.37, segundos: 72, duracao: 185, palavras: ouvidas })
    const viva = screen.getByRole('status')
    expect(viva).toHaveTextContent('Ouvindo a música.')
    expect(viva).not.toHaveTextContent('37%')
    expect(viva).not.toHaveTextContent('1:12')
    expect(screen.getByText('37%').closest('[aria-live]')).toBeNull()
  })

  it('a região viva anuncia o fim da análise', () => {
    montar({ fase: 'pronta', palavras: ouvidas, segundosGastos: 52 })
    expect(screen.getByRole('status')).toHaveTextContent('Análise pronta: 4 palavras ouvidas.')
  })
})
