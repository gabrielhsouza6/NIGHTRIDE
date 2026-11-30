import { Fullscreen } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { urlCapa } from '../api/musicas'
import type { MusicaResumo } from '../api/tipos'
import { usePlayer } from '../player/PlayerContext'
import Placa from '../components/Placa'
import { useAtalhoEspaco } from '../player/useAtalhoEspaco'
import Paisagem from './Paisagem'
import { marcarSentido, type Lugar } from './lugares'
import { pedirTelaCheia } from './telaCheia'
import estilos from './Janela.module.css'

/** A capa refletida no vidro, como o celular do passageiro espelhado na janela. */
function Reflexo({ musica }: { musica: MusicaResumo }) {
  const url = urlCapa(musica)
  const [falhou, setFalhou] = useState(false)
  if (!url || falhou) return null
  return <img key={musica.id} className={estilos.reflexo} src={url} alt="" width={300} height={300} onError={() => setFalhou(true)} />
}

/**
 * A janela do ônibus. Fica sempre no mesmo lugar da árvore, então a viagem continua ao trocar de tela;
 * o CSS a posiciona conforme o lugar (grande ao lado do banco, estreita na porta, faixa no bagageiro).
 * No ponto não há moldura: a cidade é o fundo inteiro. No tocando agora a janela é a tela inteira, só a cidade
 * dentro da moldura: a música e os controles ficam no palco da página, por cima.
 */
export default function Janela({ lugar }: { lugar: Lugar }) {
  const { atual, alternar } = usePlayer()
  const sentado = lugar === 'banco'
  // No tocando agora não há faixa do player: o atalho de espaço vem com os controles do palco.
  useAtalhoEspaco(lugar === 'janela' && atual !== null, alternar)

  return (
    <div className={estilos.celula} data-lugar={lugar}>
      {lugar !== 'janela' && lugar !== 'ponto' && <Placa className={estilos.placaTopo} chave={atual?.id} />}
      <div className={estilos.janela}>
        <Paisagem className={estilos.paisagem} />
        {sentado && atual && <Reflexo musica={atual} />}
        {sentado && (
          <div className={estilos.legenda}>
            {atual ? (
              <div key={atual.id} className={estilos.musica}>
                <p className={estilos.titulo}>{atual.titulo}</p>
                <p className={estilos.artista}>{atual.artista}</p>
              </div>
            ) : (
              <p className={estilos.parado}>Nada tocando. O ônibus espera no ponto.</p>
            )}
            {lugar === 'banco' && atual && (
              <Link
                to="/tocando"
                viewTransition
                className={estilos.olhar}
                onClick={() => {
                  marcarSentido('banco', 'janela')
                  pedirTelaCheia()
                }}
              >
                <Fullscreen size={20} aria-hidden="true" />
                Olhar pela janela
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
