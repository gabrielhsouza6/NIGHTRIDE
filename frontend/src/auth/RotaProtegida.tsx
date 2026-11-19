import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from './AuthContext'

export default function RotaProtegida({ children }: { children: ReactNode }) {
  const { usuario, carregando } = useAuth()
  const local = useLocation()

  if (carregando) return <p role="status">Carregando…</p>
  if (!usuario) {
    const atual = local.pathname + local.search
    return <Navigate to={'/entrar?voltar=' + encodeURIComponent(atual)} replace />
  }
  return <>{children}</>
}
