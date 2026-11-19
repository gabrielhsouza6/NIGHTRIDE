import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { ErroApi } from '../../api/cliente'
import { ContaCriadaSemLogin, useAuth } from '../../auth/AuthContext'
import { destinoDepoisDeEntrar } from '../../auth/voltar'
import Campo from '../../components/Campo'
import { useTituloPagina } from '../../components/tituloPagina'
import Placa from '../../components/Placa'
import estilos from './Cadastrar.module.css'

const CAMPOS = ['nomeExibicao', 'username', 'email', 'senha'] as const
type NomeCampo = (typeof CAMPOS)[number]

export default function Cadastrar() {
  useTituloPagina('Criar conta')
  const { usuario, cadastrar } = useAuth()
  const [params] = useSearchParams()
  const voltar = params.get('voltar')
  const [valores, setValores] = useState<Record<NomeCampo, string>>({
    nomeExibicao: '',
    username: '',
    email: '',
    senha: '',
  })
  const [erro, setErro] = useState<string | null>(null)
  const [camposComErro, setCamposComErro] = useState<Record<string, string>>({})
  const [enviando, setEnviando] = useState(false)
  const [falhas, setFalhas] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)
  const alertaRef = useRef<HTMLParagraphElement>(null)
  const navegar = useNavigate()

  // Depois de uma falha, o foco vai ao primeiro campo inválido ou ao erro do topo.
  useEffect(() => {
    if (falhas === 0) return
    const invalido = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    ;(invalido ?? alertaRef.current)?.focus()
  }, [falhas])

  if (usuario) return <Navigate to={destinoDepoisDeEntrar(voltar)} replace />

  function mudar(campo: NomeCampo) {
    return (e: { target: { value: string } }) => setValores((v) => ({ ...v, [campo]: e.target.value }))
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    setErro(null)
    const faltando: Record<string, string> = {}
    if (!valores.nomeExibicao.trim()) faltando.nomeExibicao = 'Informe seu nome.'
    if (!valores.username.trim()) faltando.username = 'Escolha um nome de usuário.'
    if (!valores.email.trim()) faltando.email = 'Informe seu e-mail.'
    if (!valores.senha) faltando.senha = 'Escolha uma senha.'
    setCamposComErro(faltando)
    if (Object.keys(faltando).length > 0) {
      setFalhas((n) => n + 1)
      return
    }

    setEnviando(true)
    try {
      await cadastrar({
        nomeExibicao: valores.nomeExibicao.trim(),
        username: valores.username.trim(),
        email: valores.email.trim(),
        senha: valores.senha,
      })
    } catch (e) {
      if (e instanceof ContaCriadaSemLogin) {
        const destino = voltar ? `/entrar?voltar=${encodeURIComponent(voltar)}` : '/entrar'
        navegar(destino, { replace: true, state: { aviso: e.message } })
        return
      }
      if (e instanceof ErroApi) {
        const campos = e.campos
        setCamposComErro(campos)
        // Sem erro por campo (ou campo desconhecido), mostra a mensagem geral no topo.
        const mapeado = Object.keys(campos).some((c) => (CAMPOS as readonly string[]).includes(c))
        setErro(mapeado ? null : e.message)
      } else {
        setErro('Não foi possível falar com o servidor. Confira sua conexão e tente de novo.')
      }
      setEnviando(false)
      setFalhas((n) => n + 1)
    }
  }

  const destinoEntrar = voltar ? `/entrar?voltar=${encodeURIComponent(voltar)}` : '/entrar'

  return (
    <main className={estilos.pagina}>
      <Placa className={estilos.placa} />
      <form ref={formRef} className={estilos.formulario} onSubmit={enviar} noValidate aria-busy={enviando}>
        <h1 className={estilos.titulo}>Criar conta</h1>
        {erro && (
          <p ref={alertaRef} tabIndex={-1} role="alert" className={estilos.alerta}>
            {erro}
          </p>
        )}
        <Campo
          rotulo="Nome"
          name="nomeExibicao"
          value={valores.nomeExibicao}
          onChange={mudar('nomeExibicao')}
          erro={camposComErro.nomeExibicao}
          autoComplete="name"
          maxLength={60}
          readOnly={enviando}
        />
        <Campo
          rotulo="Nome de usuário"
          name="username"
          value={valores.username}
          onChange={mudar('username')}
          erro={camposComErro.username}
          dica="De 3 a 30 caracteres: letras minúsculas, números, ponto e sublinhado."
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={30}
          readOnly={enviando}
        />
        <Campo
          rotulo="E-mail"
          name="email"
          type="email"
          value={valores.email}
          onChange={mudar('email')}
          erro={camposComErro.email}
          autoComplete="email"
          readOnly={enviando}
        />
        <Campo
          rotulo="Senha"
          name="senha"
          type="password"
          value={valores.senha}
          onChange={mudar('senha')}
          erro={camposComErro.senha}
          dica="De 8 a 72 caracteres."
          autoComplete="new-password"
          maxLength={72}
          readOnly={enviando}
        />
        <button type="submit" className={estilos.primario} aria-disabled={enviando}>
          {enviando ? 'Criando conta…' : 'Criar conta'}
        </button>
        <p className={estilos.troca}>
          Já tem conta? <Link to={destinoEntrar}>Entrar</Link>
        </p>
      </form>
    </main>
  )
}
