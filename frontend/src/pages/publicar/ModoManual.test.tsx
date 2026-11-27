import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VersoAlinhado } from './alinharLetra'
import ModoManual from './ModoManual'

function Pai({ onMarcado, letraInicial = 'segue o ônibus' }: { onMarcado(v: VersoAlinhado[] | null): void; letraInicial?: string }) {
  const [letra, setLetra] = useState(letraInicial)
  return <ModoManual letra={letra} onLetra={setLetra} audio="blob:musica" onMarcado={onMarcado} />
}

function audioDaSecao(): HTMLAudioElement {
  return document.querySelector('audio') as HTMLAudioElement
}

function tempoAtual(segundos: number) {
  Object.defineProperty(audioDaSecao(), 'currentTime', { configurable: true, writable: true, value: segundos })
}

describe('ModoManual', () => {
  let play: ReturnType<typeof vi.spyOn>
  let pause: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
    pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })

  it('Espaço marca a próxima com o tempo do áudio e Backspace desfaz', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    const secao = screen.getByRole('region', { name: 'Marcar à mão' })
    secao.focus()
    expect(screen.getByText('0 de 3 palavras marcadas')).toBeInTheDocument()

    tempoAtual(12.4)
    await user.keyboard(' ')
    expect(screen.getByText('1 de 3 palavras marcadas')).toBeInTheDocument()
    expect(screen.getByLabelText('Segundos de segue')).toHaveValue('12.40')
    expect(screen.getByRole('button', { name: /Marcar "o" agora/ })).toBeInTheDocument()

    await user.keyboard('{Backspace}')
    expect(screen.getByText('0 de 3 palavras marcadas')).toBeInTheDocument()
    expect(screen.getByLabelText('Segundos de segue')).toHaveValue('')
  })

  it('digitar espaço na textarea ou numa caixa de segundos não marca', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    tempoAtual(5)
    await user.type(screen.getByLabelText('Letra'), ' x')
    await user.type(screen.getByLabelText('Segundos de segue'), ' ')
    expect(screen.getByText('0 de 4 palavras marcadas')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Segundos de segue'), '{Backspace}')
    expect(screen.getByText('0 de 4 palavras marcadas')).toBeInTheDocument()
  })

  it('não pausa a música ao redesenhar, só ao desmontar', () => {
    const { unmount } = render(<Pai onMarcado={vi.fn()} />)
    const audio = audioDaSecao()
    fireEvent.play(audio)
    fireEvent.timeUpdate(audio)
    fireEvent.durationChange(audio)
    expect(pause).not.toHaveBeenCalled()
    unmount()
    expect(pause).toHaveBeenCalledTimes(1)
  })

  it('Espaço com o botão de marcar em foco marca uma vez só', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    tempoAtual(4)
    screen.getByRole('button', { name: /Marcar "segue" agora/ }).focus()
    await user.keyboard(' ')
    expect(screen.getByText('1 de 3 palavras marcadas')).toBeInTheDocument()
  })

  it('Espaço no botão Tocar toca e não marca; depois de tocar o foco vai ao botão de marcar', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    screen.getByRole('button', { name: 'Tocar' }).focus()
    await user.keyboard(' ')
    expect(play).toHaveBeenCalledTimes(1)
    expect(screen.getByText('0 de 3 palavras marcadas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Marcar "segue" agora/ })).toHaveFocus()
  })

  it('clicar em Tocar leva o foco ao botão de marcar', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Tocar' }))
    expect(screen.getByRole('button', { name: /Marcar "segue" agora/ })).toHaveFocus()
  })

  it('Espaço na barra de posição marca', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    tempoAtual(3)
    screen.getByRole('slider', { name: 'Posição na música' }).focus()
    await user.keyboard(' ')
    expect(screen.getByText('1 de 3 palavras marcadas')).toBeInTheDocument()
  })

  it('o botão marca por clique', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    tempoAtual(2)
    await user.click(screen.getByRole('button', { name: /Marcar "segue" agora/ }))
    expect(screen.getByText('1 de 3 palavras marcadas')).toBeInTheDocument()
  })

  it('clicar numa palavra a torna a próxima', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'ônibus' }))
    expect(screen.getByRole('button', { name: /Marcar "ônibus" agora/ })).toBeInTheDocument()
  })

  it('onMarcado recebe null até todas terem tempo e os versos quando completas', async () => {
    const user = userEvent.setup()
    const onMarcado = vi.fn()
    render(<Pai onMarcado={onMarcado} />)
    expect(onMarcado).toHaveBeenLastCalledWith(null, 3)
    screen.getByRole('region', { name: 'Marcar à mão' }).focus()
    tempoAtual(1)
    await user.keyboard(' ')
    tempoAtual(2)
    await user.keyboard(' ')
    expect(onMarcado).toHaveBeenLastCalledWith(null, 1)
    tempoAtual(3)
    await user.keyboard(' ')
    expect(onMarcado).toHaveBeenLastCalledWith([
      [
        { texto: 'segue', inicio: 1, casou: true },
        { texto: 'o', inicio: 2, casou: true },
        { texto: 'ônibus', inicio: 3, casou: true },
      ],
    ], 0)
  })

  it('editar a caixa de segundos aceita 0:12.4 ao sair do campo', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    const caixa = screen.getByLabelText('Segundos de segue')
    await user.type(caixa, '0:12.4')
    await user.tab()
    expect(screen.getByText('1 de 3 palavras marcadas')).toBeInTheDocument()
    expect(caixa).toHaveValue('12.40')
  })

  it('mudar a letra mantém as marcas das palavras que não mudaram', async () => {
    const user = userEvent.setup()
    render(<Pai onMarcado={vi.fn()} />)
    screen.getByRole('region', { name: 'Marcar à mão' }).focus()
    tempoAtual(1)
    await user.keyboard(' ')
    await user.type(screen.getByLabelText('Letra'), ' roxo')
    expect(screen.getByText('1 de 4 palavras marcadas')).toBeInTheDocument()
    expect(screen.getByLabelText('Segundos de segue')).toHaveValue('1.00')
  })

  it('sem áudio avisa e não marca', () => {
    render(<ModoManual letra="a b" onLetra={vi.fn()} audio={null} onMarcado={vi.fn()} />)
    expect(screen.getByText('Escolha o áudio acima para tocar a música e marcar.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Marcar "a" agora/ })).toBeDisabled()
  })

  it('mostra o erro recebido', () => {
    render(<ModoManual letra="a" onLetra={vi.fn()} audio="blob:x" onMarcado={vi.fn()} erro="Falta marcar 1 palavra." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Falta marcar 1 palavra.')
  })
})
