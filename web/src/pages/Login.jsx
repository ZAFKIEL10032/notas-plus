// Pantalla de inicio de sesión para docentes
import { useState } from 'react'
import { Navigate, useLocation, useNavigate, Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { LogIn, Loader2, Eye, ArrowLeft, Lock } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Input, Field, Button, ErrorCaja } from '@/components/ui'

export default function Login() {
  const { iniciarSesion, puedeEditar, modoDemo } = useAuth()
  const navegar = useNavigate()
  const destino = useLocation().state?.desde || '/'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [enviando, setEnviando] = useState(false)

  if (puedeEditar && !modoDemo) return <Navigate to={destino} replace />

  const enviar = async (e) => {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    try {
      await iniciarSesion(email.trim(), password)
      navegar(destino, { replace: true })
    } catch (err) {
      setError(err.message)
    }
    setEnviando(false)
  }

  return (
    <div className="relative z-10 flex min-h-full items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md rounded-3xl border border-borde bg-panel/80 p-8 shadow-2xl backdrop-blur-xl"
      >
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-acento to-fuchsia-500 shadow-[0_0_40px_-6px_#8b5cf6]">
            <Lock className="text-white" size={24} />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">Acceso docente</h1>
          <p className="mt-1 text-sm text-tenue">Inicia sesión para registrar y editar notas.</p>
        </div>

        {modoDemo ? (
          <p className="rounded-xl border border-aviso/30 bg-aviso/10 p-4 text-sm text-aviso">
            La web está en modo demo: ya puedes editar sin iniciar sesión. Conecta Supabase en <code>.env.local</code> para usar cuentas reales.
          </p>
        ) : (
          <form onSubmit={enviar} className="flex flex-col gap-4">
            <Field label="Correo">
              <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="docente@univalle.edu" />
            </Field>
            <Field label="Contraseña">
              <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {error && <ErrorCaja mensaje={error} />}
            <Button type="submit" disabled={enviando} className="mt-2 py-2.5">
              {enviando ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />} Iniciar sesión
            </Button>
          </form>
        )}

        <div className="mt-6 flex items-center justify-between text-xs text-tenue">
          <Link to="/" className="inline-flex items-center gap-1 hover:text-texto"><ArrowLeft size={13} /> Volver</Link>
          <span className="inline-flex items-center gap-1"><Eye size={13} /> Sin sesión puedes ver todo en modo lectura</span>
        </div>
      </motion.div>
    </div>
  )
}
