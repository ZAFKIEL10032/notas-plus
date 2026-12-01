// Botón que aparece en lugar de "Nuevo / Editar" cuando no hay sesión
import { Link, useLocation } from 'react-router-dom'
import { Lock } from 'lucide-react'

export default function BotonEntrar({ texto = 'Inicia sesión para editar' }) {
  const { pathname } = useLocation()
  return (
    <Link
      to="/login"
      state={{ desde: pathname }}
      className="inline-flex items-center gap-2 rounded-xl border border-borde bg-panel-2 px-3.5 py-2 text-sm font-medium text-tenue transition hover:border-acento/50 hover:text-acento-suave"
    >
      <Lock size={15} /> {texto}
    </Link>
  )
}
