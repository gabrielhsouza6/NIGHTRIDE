import { Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { listarFavoritas } from '../../api/favoritos'
import type { MusicaResumo } from '../../api/tipos'
import Carregando from '../../components/Carregando'
import EstadoVazio from '../../components/EstadoVazio'
import ListaMusicas from '../../components/ListaMusicas'
import { useTituloPagina } from '../../components/tituloPagina'
import estilosPagina from '../../components/Pagina.module.css'
import { usePlayer } from '../../player/PlayerContext'
import estilos from './Favoritos.module.css'

type Situacao = 'carregando' | 'ok' | 'erro'

export default function Favoritos() {
  useTituloPagina('Músicas favoritas')
  const { tocar } = usePlayer()
  const [situacao, setSituacao] = useState<Situacao>('carregando')
  const [musicas, setMusicas] = useState<MusicaResumo[]>([])
  const [pagina, setPagina] = useState(0)
  const [totalPaginas, setTotalPaginas] = useState(1)
  const [mensagem, setMensagem] = useState('')
  const [carregandoMais, setCarregandoMais] = useState(false)
  const [erroMais, setErroMais] = useState('')
  const ativo = useRef(true)

  useEffect(() => {
    ativo.current = true
    listarFavoritas(0)
      .then((r) => {
        if (!ativo.current) return
        setMusicas(r.conteudo)
        setPagina(r.pagina)
        setTotalPaginas(r.totalPaginas)
        setSituacao('ok')
      })
      .catch((e: unknown) => {
        if (!ativo.current) return
        setMensagem(e instanceof ErroApi && e.message ? e.message : 'Não foi possível carregar suas favoritas. Tente de novo.')
        setSituacao('erro')
      })
    return () => {
      ativo.current = false
    }
  }, [])

  async function mostrarMais() {
    if (carregandoMais) return
    setCarregandoMais(true)
    setErroMais('')
    try {
      const r = await listarFavoritas(pagina + 1)
      if (!ativo.current) return
      setMusicas((atuais) => {
        const ids = new Set(atuais.map((m) => m.id))
        return [...atuais, ...r.conteudo.filter((m) => !ids.has(m.id))]
      })
      setPagina(r.pagina)
      setTotalPaginas(r.totalPaginas)
    } catch {
      if (ativo.current) setErroMais('Não foi possível carregar mais. Tente de novo.')
    } finally {
      if (ativo.current) setCarregandoMais(false)
    }
  }

  return (
    <main className={estilosPagina.pagina}>
      <div className={estilos.topo}>
        <h1 className={estilosPagina.titulo}>Favoritas</h1>
        {situacao === 'ok' && musicas.length > 0 && (
          <button type="button" className={estilos.primario} onClick={() => tocar(musicas[0], musicas)}>
            <Play size={20} fill="currentColor" aria-hidden="true" />
            Tocar tudo
          </button>
        )}
      </div>

      {situacao === 'carregando' && <Carregando />}
      {situacao === 'erro' && (
        <p className={estilos.erro} role="alert">
          {mensagem}
        </p>
      )}
      {situacao === 'ok' && (
        <>
          <ListaMusicas
            musicas={musicas}
            vazio={
              <EstadoVazio
                titulo="Nenhuma favorita ainda"
                texto="Toque no coração de uma música para guardá-la aqui."
                acao={
                  <Link to="/buscar" className={estilos.primario}>
                    Buscar músicas
                  </Link>
                }
              />
            }
          />
          {erroMais && (
            <p className={estilos.erro} role="alert">
              {erroMais}
            </p>
          )}
          {pagina + 1 < totalPaginas && (
            <button type="button" className={estilos.secundario} aria-disabled={carregandoMais} onClick={mostrarMais}>
              {carregandoMais ? 'Carregando…' : 'Mostrar mais'}
            </button>
          )}
        </>
      )}
    </main>
  )
}
