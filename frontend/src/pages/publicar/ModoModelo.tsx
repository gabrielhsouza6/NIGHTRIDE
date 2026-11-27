import { useDeferredValue, useId, useMemo, useState, type ReactNode } from 'react'
import { alinharLetra, letraDasOuvidas, type PalavraOuvida, type VersoAlinhado } from './alinharLetra'
import estilos from './ModoModelo.module.css'
import { tempoCurto } from './prepararEnvio'
import type { EstadoUi } from './useAnalise'

type Props = {
  analise: EstadoUi
  letra: string
  onLetra(letra: string): void
  onTentarDeNovo(): void
  onAjustarAMao(versos: VersoAlinhado[]): void
}

/** Quantas palavras ouvidas a faixa mantém na tela (as mais novas); o resto já saiu pela borda de cima. */
const PALAVRAS_NA_FAIXA = 60

type EstadoEtapa = 'espera' | 'agora' | 'feita' | 'erro'
type Etapa = { titulo: string; estado: EstadoEtapa; info: ReactNode }

/** "1:12": minutos e segundos inteiros. */
function relogio(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function tamanho(bytes: number): string {
  if (bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) return `${mb.toFixed(1).replace('.', ',')} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function etapasDe(analise: EstadoUi, palavrasOuvidas: number): Etapa[] {
  const ouvindo = (estado: EstadoEtapa, info: ReactNode): Etapa => ({ titulo: 'Ouvindo a música', estado, info })
  const alinhando = (estado: EstadoEtapa, info: ReactNode = ''): Etapa => ({
    titulo: 'Alinhando a sua letra',
    estado,
    info,
  })
  const enviando = (estado: EstadoEtapa, info: ReactNode = ''): Etapa => ({
    titulo: 'Enviando o áudio para análise',
    estado,
    info,
  })

  switch (analise.fase) {
    case 'enviando':
      return [enviando('agora', tamanho(analise.bytes)), ouvindo('espera', ''), alinhando('espera')]
    case 'na-fila':
      return [
        enviando('feita', 'enviado'),
        ouvindo(
          'agora',
          analise.posicao <= 0
            ? 'Na fila, você é o próximo'
            : `Na fila, ${analise.posicao} ${analise.posicao === 1 ? 'análise antes' : 'análises antes'} da sua`,
        ),
        alinhando('espera'),
      ]
    case 'ouvindo':
      return [
        enviando('feita', 'enviado'),
        ouvindo(
          'agora',
          <>
            <span>{Math.round(analise.progresso * 100)}%</span>{' '}
            <span>
              {relogio(analise.segundos)} de {relogio(analise.duracao)}
            </span>
          </>,
        ),
        alinhando('espera'),
      ]
    case 'pronta':
      return [
        enviando('feita', 'enviado'),
        ouvindo(
          'feita',
          `concluído em ${Math.max(1, Math.round(analise.segundosGastos))} s, ${palavrasOuvidas} ${palavrasOuvidas === 1 ? 'palavra ouvida' : 'palavras ouvidas'}`,
        ),
        alinhando('feita', 'ao vivo, enquanto você digita'),
      ]
    case 'erro':
      return [enviando('espera'), ouvindo('erro', analise.mensagem), alinhando('espera')]
    case 'sem-audio':
      return []
  }
}

/** O que o leitor de tela ouve: só a mudança de etapa e o fim, nunca a porcentagem nem o relógio. */
function anuncioDe(analise: EstadoUi): string {
  switch (analise.fase) {
    case 'enviando':
      return 'Enviando o áudio para análise.'
    case 'na-fila':
      return 'Na fila para a análise.'
    case 'ouvindo':
      return 'Ouvindo a música.'
    case 'pronta':
      return `Análise pronta: ${analise.palavras.length} ${analise.palavras.length === 1 ? 'palavra ouvida' : 'palavras ouvidas'}.`
    case 'erro':
      return `Erro na análise: ${analise.mensagem}`
    case 'sem-audio':
      return ''
  }
}

function progressoDe(analise: EstadoUi): number {
  if (analise.fase === 'ouvindo') return analise.progresso
  return analise.fase === 'pronta' ? 1 : 0
}

const CLASSE_ETAPA: Record<EstadoEtapa, string> = {
  espera: '',
  agora: estilos.agora,
  feita: estilos.feita,
  erro: estilos.erroEtapa,
}

export default function ModoModelo({ analise, letra, onLetra, onTentarDeNovo, onAjustarAMao }: Props) {
  const idLetra = useId()
  const letraAdiada = useDeferredValue(letra)
  const ouvidas: PalavraOuvida[] | null = analise.fase === 'pronta' ? analise.palavras : null
  const faixa: PalavraOuvida[] =
    analise.fase === 'ouvindo' || analise.fase === 'pronta' ? analise.palavras : []

  const alinhado = useMemo(
    () => (ouvidas && letraAdiada.trim() !== '' ? alinharLetra(letraAdiada, ouvidas) : null),
    [ouvidas, letraAdiada],
  )

  const versos = alinhado?.versos ?? null

  // Bloquinhos cujo tempo mudou desde o último alinhamento acendem rápido (os da primeira vez entram quietos).
  // Estado derivado durante o render: guarda os versos anteriores para comparar sem ler ref.
  const [anterior, setAnterior] = useState<{ versos: VersoAlinhado[] | null; acesos: Set<string> }>({
    versos: null,
    acesos: new Set(),
  })
  if (anterior.versos !== versos) {
    const acesos = new Set<string>()
    if (versos && anterior.versos) {
      versos.forEach((verso, i) =>
        verso.forEach((p, j) => {
          const antes = anterior.versos?.[i]?.[j]
          if (antes && antes.inicio !== p.inicio) acesos.add(`${i}:${j}`)
        }),
      )
    }
    setAnterior({ versos, acesos })
  }
  const acesos = anterior.acesos

  const etapas = etapasDe(analise, ouvidas?.length ?? 0)
  const terminouVazia = analise.fase === 'pronta' && letra.trim() === '' && analise.palavras.length > 0
  const semPalavras = analise.fase === 'pronta' && analise.palavras.length === 0
  const inicioFaixa = Math.max(0, faixa.length - PALAVRAS_NA_FAIXA)
  const estimadas = alinhado ? alinhado.total - alinhado.casadas : 0

  return (
    <div className={estilos.modo}>
      {analise.fase === 'sem-audio' ? (
        <p className={estilos.nota}>Escolha o áudio acima para o modelo ouvir a música.</p>
      ) : (
        <div className={estilos.painel}>
          <p className={estilos.somenteLeitor} role="status">
            {anuncioDe(analise)}
          </p>
          <ol className={estilos.etapas}>
            {etapas.map((etapa) => (
              <li key={etapa.titulo} className={`${estilos.etapa} ${CLASSE_ETAPA[etapa.estado]}`}>
                <span className={estilos.marca} aria-hidden="true" />
                <span className={estilos.titulo}>{etapa.titulo}</span>
                <small className={estilos.info}>{etapa.info}</small>
              </li>
            ))}
          </ol>
          <div className={estilos.barra} aria-hidden="true">
            <i style={{ width: `${Math.round(progressoDe(analise) * 100)}%` }} />
          </div>

          {analise.fase === 'erro' && (
            <div>
              <button type="button" className={estilos.botao} onClick={onTentarDeNovo}>
                Tentar de novo
              </button>
            </div>
          )}

          {faixa.length > 0 && (
            <div>
              <div className={estilos.rotuloOuvido}>O que o modelo está ouvindo</div>
              <div className={estilos.ouvido} aria-hidden="true">
                {faixa.slice(inicioFaixa).map((p, i, parte) => (
                  <span
                    key={inicioFaixa + i}
                    className={`${estilos.palavraOuvida} ${analise.fase === 'ouvindo' && i === parte.length - 1 ? estilos.nova : ''}`}
                  >
                    {p.texto}
                    <i>{tempoCurto(p.inicio)}</i>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {semPalavras && (
        <p className={estilos.nota} role="status">
          O modelo não encontrou palavras cantadas nesta música. Marque à mão.
        </p>
      )}

      {terminouVazia && analise.fase === 'pronta' && (
        <div className={estilos.sugestao}>
          <p>O campo está vazio. Quer começar pela letra que o modelo ouviu e corrigir o que ele errou?</p>
          <button type="button" className={estilos.botao} onClick={() => onLetra(letraDasOuvidas(analise.palavras))}>
            Usar a letra ouvida
          </button>
        </div>
      )}

      <div className={estilos.lado}>
        <div className={estilos.coluna}>
          <label htmlFor={idLetra} className={estilos.rotulo}>
            Letra
          </label>
          <textarea
            id={idLetra}
            className={estilos.letra}
            value={letra}
            onChange={(e) => onLetra(e.target.value)}
            spellCheck={false}
          />
        </div>
        <div className={estilos.coluna}>
          <span className={estilos.rotulo}>Tempo de cada palavra</span>
          <div className={estilos.tempos}>
            {versos ? (
              versos.map((verso, i) => (
                <div key={i} className={estilos.linha}>
                  {verso.map((p, j) => (
                    <span
                      key={j}
                      className={`${estilos.pal} ${p.casou ? estilos.casou : estilos.estimada} ${acesos.has(`${i}:${j}`) ? estilos.acende : ''}`}
                    >
                      {p.texto}
                      <small>{tempoCurto(p.inicio)}</small>
                    </span>
                  ))}
                </div>
              ))
            ) : (
              <p className={estilos.nota}>
                {ouvidas ? 'Digite a letra para ver o tempo de cada palavra.' : 'Aparece quando o modelo terminar de ouvir.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {alinhado && versos && (
        <div className={estilos.resumo}>
          <div aria-live="polite">
            <p className={estilos.resumoTexto}>
              <b>
                {alinhado.casadas} de {alinhado.total}
              </b>{' '}
              palavras casaram com o que o modelo ouviu
              {estimadas > 0
                ? `; ${estimadas} ${estimadas === 1 ? 'ficou com tempo estimado' : 'ficaram com tempo estimado'}.`
                : '.'}
            </p>
            <p className={estilos.legenda}>
              <span className={estilos.legendaCasou}>casou com o que ele ouviu</span>
              <span className={estilos.legendaEstimada}>tempo estimado</span>
            </p>
          </div>
          <button type="button" className={estilos.botao} onClick={() => onAjustarAMao(versos)}>
            Ajustar à mão
          </button>
        </div>
      )}
    </div>
  )
}
