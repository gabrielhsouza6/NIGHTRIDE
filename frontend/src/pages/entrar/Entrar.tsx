import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { useAuth } from '../../auth/AuthContext'
import { destinoDepoisDeEntrar } from '../../auth/voltar'
import Campo from '../../components/Campo'
import { useTituloPagina } from '../../components/tituloPagina'
import Placa from '../../components/Placa'
import { prepararPartida } from '../../cena/somPartida'
import estilos from './Entrar.module.css'

export default function Entrar() {
  useTituloPagina('Entrar')
  const { usuario, entrar } = useAuth()
  const [params] = useSearchParams()
  const voltar = params.get('voltar')
  const [login, setLogin] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [camposComErro, setCamposComErro] = useState<Record<string, string>>({})
  const [enviando, setEnviando] = useState(false)
  const [falhas, setFalhas] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)
  const alertaRef = useRef<HTMLParagraphElement>(null)
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso

  // Depois de uma falha, o foco vai ao primeiro campo inválido ou ao erro do topo.
  useEffect(() => {
    if (falhas === 0) return
    const invalido = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    ;(invalido ?? alertaRef.current)?.focus()
  }, [falhas])

  if (usuario) return <Navigate to={destinoDepoisDeEntrar(voltar)} replace />

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    setErro(null)
    const faltando: Record<string, string> = {}
    if (!login.trim()) faltando.login = 'Informe seu usuário ou e-mail.'
    if (!senha) faltando.senha = 'Informe sua senha.'
    setCamposComErro(faltando)
    if (Object.keys(faltando).length > 0) {
      setFalhas((n) => n + 1)
      return
    }

    setEnviando(true)
    // O som é preparado já no clique (os navegadores só liberam áudio num gesto) e só toca se a entrada der certo.
    const partida = prepararPartida()
    try {
      await entrar(login.trim(), senha)
      partida.tocar()
    } catch (e) {
      partida.descartar()
      if (e instanceof ErroApi) {
        setErro(e.message)
        setCamposComErro(e.campos)
      } else {
        setErro('Não foi possível falar com o servidor. Confira sua conexão e tente de novo.')
      }
      setEnviando(false)
      setFalhas((n) => n + 1)
    }
  }

  const destinoCadastro = voltar ? `/cadastrar?voltar=${encodeURIComponent(voltar)}` : '/cadastrar'

  return (
    <main className={estilos.pagina}>
      <Placa className={estilos.placa} />
      <form ref={formRef} className={estilos.formulario} onSubmit={enviar} noValidate aria-busy={enviando}>
        <h1 className={estilos.titulo}>Entrar</h1>
        {aviso && !erro && (
          <p role="status" className={estilos.aviso}>
            {aviso}
          </p>
        )}
        {erro && (
          <p ref={alertaRef} tabIndex={-1} role="alert" className={estilos.alerta}>
            {erro}
          </p>
        )}
        <Campo
          rotulo="Usuário ou e-mail"
          name="login"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          erro={camposComErro.login}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          readOnly={enviando}
        />
        <Campo
          rotulo="Senha"
          name="senha"
          type="password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          erro={camposComErro.senha}
          autoComplete="current-password"
          readOnly={enviando}
        />
        <button type="submit" className={estilos.primario} aria-disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
        <p className={estilos.troca}>
          Ainda não tem conta? <Link to={destinoCadastro}>Criar conta</Link>
        </p>
      </form>
    </main>
  )
}
