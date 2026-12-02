// Estructura general: barra lateral (escritorio) / barra superior e inferior (celular) + contenido
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { LayoutDashboard, Users, ClipboardList, Library, Database, BarChart3, TrendingUp, FlaskConical, LogIn, LogOut, UserCircle2, Search, Sun, Moon } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useTema } from '@/context/TemaContext'
import { api, MODO_DEMO } from '@/services/api'
import Paleta, { abrirPaleta } from './Paleta'
import { cn } from './ui'

const RUTAS = [
  { a: '/', texto: 'Dashboard', corto: 'Inicio', icono: LayoutDashboard },
  { a: '/alumnos', texto: 'Alumnos', corto: 'Alumnos', icono: Users },
  { a: '/evaluaciones', texto: 'Evaluaciones', corto: 'Notas', icono: ClipboardList },
  { a: '/catalogo', texto: 'Catálogo', corto: 'Catálogo', icono: Library },
  { a: '/modelo', texto: 'Modelo de datos', corto: 'Modelo', icono: Database, soloEscritorio: true },
  { a: '/analisis', texto: 'Análisis', corto: 'Análisis', icono: BarChart3 },
  { a: '/prediccion', texto: 'Predicción', corto: 'Predecir', icono: TrendingUp },
  { a: '/sql', texto: 'Laboratorio SQL', corto: 'SQL', icono: FlaskConical, soloEscritorio: true },
]

const esMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-xl px-2" aria-label="Notas+, ir al inicio">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-acento to-fuchsia-500 shadow-[0_0_24px_-4px_#8b5cf6]">
        {/* Marca: barras que suben (notas que mejoran) + el "+" de Notas+ */}
        <svg viewBox="0 0 32 32" className="h-9 w-9" aria-hidden="true">
          <rect x="7" y="17" width="4.5" height="8" rx="1.6" fill="#fff" fillOpacity=".55" />
          <rect x="13.75" y="13" width="4.5" height="12" rx="1.6" fill="#fff" fillOpacity=".8" />
          <rect x="20.5" y="9" width="4.5" height="16" rx="1.6" fill="#fff" />
          <path d="M10 6.5v6M7 9.5h6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </div>
      <div className="leading-tight">
        <p className="font-semibold tracking-tight">
          Notas<span className="text-acento">+</span>
        </p>
        <p className="text-[11px] text-tenue">Análisis académico</p>
      </div>
    </Link>
  )
}

// Indicador "En vivo": parpadea y avisa "Actualizado" cada vez que llega un cambio de la base
function EnVivo({ compacto = false }) {
  const [ultimo, setUltimo] = useState(null)
  const [reciente, setReciente] = useState(false)

  useEffect(() => {
    let t
    const quitar = api.suscribir(() => {
      setUltimo(new Date())
      setReciente(true)
      clearTimeout(t)
      t = setTimeout(() => setReciente(false), 2500)
    })
    return () => {
      clearTimeout(t)
      quitar()
    }
  }, [])

  const color = MODO_DEMO ? 'bg-aviso' : 'bg-ok'
  const texto = reciente ? 'Actualizado' : MODO_DEMO ? 'Modo demo' : 'En vivo'
  return (
    <div
      role="status"
      aria-live="polite"
      title={ultimo ? `Último cambio recibido: ${ultimo.toLocaleTimeString('es-BO')}` : 'Esperando cambios'}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border text-xs font-medium transition-colors',
        reciente ? 'border-ok/40 bg-ok/15 text-ok' : 'border-borde bg-panel-2 text-tenue',
        compacto ? 'px-2 py-1' : 'px-2.5 py-1',
      )}
    >
      <span className="relative flex h-2 w-2">
        <span className={cn('absolute inline-flex h-full w-full rounded-full opacity-70', color, reciente ? 'animate-ping' : 'punto-vivo')} />
        <span className={cn('relative inline-flex h-2 w-2 rounded-full', color)} />
      </span>
      {/* en celular solo se ve el punto (el texto queda para lectores de pantalla) */}
      <span className={compacto ? 'sr-only sm:not-sr-only' : ''}>{texto}</span>
    </div>
  )
}

function BotonTema() {
  const { tema, alternar } = useTema()
  const Icono = tema === 'oscuro' ? Sun : Moon
  const texto = tema === 'oscuro' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
  return (
    <button onClick={alternar} title={texto} aria-label={texto} className="rounded-xl border border-borde bg-panel-2 p-2 text-tenue transition hover:text-texto cursor-pointer">
      <Icono size={16} />
    </button>
  )
}

// Muestra quién inició sesión, o el botón para entrar
function Sesion({ compacto = false }) {
  const { usuario, modoDemo, cerrarSesion } = useAuth()
  const ubicacion = useLocation()
  if (modoDemo) return null
  if (!usuario)
    return (
      <Link
        to="/login"
        state={{ desde: ubicacion.pathname }}
        className={cn('flex items-center justify-center gap-2 rounded-xl bg-acento/15 text-sm font-medium text-acento-suave transition hover:bg-acento/25', compacto ? 'px-3 py-1.5 text-xs' : 'px-3 py-2.5')}
      >
        <LogIn size={compacto ? 14 : 16} /> {compacto ? 'Entrar' : 'Iniciar sesión docente'}
      </Link>
    )
  return (
    <div className={cn('flex items-center gap-2', compacto ? '' : 'rounded-xl border border-borde bg-panel-2 p-3')}>
      {!compacto && <UserCircle2 size={28} className="shrink-0 text-acento-suave" aria-hidden />}
      {!compacto && (
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-xs text-tenue">Docente</p>
          <p className="truncate text-sm font-medium">{usuario.email}</p>
        </div>
      )}
      <button onClick={cerrarSesion} title="Cerrar sesión" aria-label="Cerrar sesión" className="rounded-lg p-2 text-tenue transition hover:bg-sutil hover:text-mal cursor-pointer">
        <LogOut size={16} />
      </button>
    </div>
  )
}

export default function Layout() {
  const ubicacion = useLocation()
  return (
    <div className="relative z-10 flex min-h-full">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-xl focus:bg-acento focus:px-4 focus:py-2 focus:text-white">
        Saltar al contenido
      </a>

      {/* Barra lateral (pantallas grandes) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-borde bg-panel/60 p-4 backdrop-blur-xl lg:flex">
        <Logo />

        <button
          onClick={abrirPaleta}
          className="mt-6 flex items-center gap-2 rounded-xl border border-borde bg-panel-2 px-3 py-2 text-sm text-tenue transition hover:border-acento/40 hover:text-texto cursor-pointer"
        >
          <Search size={15} aria-hidden />
          <span className="flex-1 text-left">Buscar…</span>
          <kbd className="rounded-md border border-borde px-1.5 text-[10px]">{esMac ? '⌘' : 'Ctrl'} K</kbd>
        </button>

        <nav aria-label="Principal" className="mt-4 flex flex-col gap-1">
          {RUTAS.map(({ a, texto, icono: Icono }) => (
            <NavLink
              key={a}
              to={a}
              end={a === '/'}
              className={({ isActive }) =>
                cn(
                  'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                  isActive ? 'bg-acento/15 text-texto' : 'text-tenue hover:bg-sutil hover:text-texto',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="activo" className="absolute left-0 h-5 w-1 rounded-r-full bg-acento" />}
                  <Icono size={18} className={isActive ? 'text-acento-suave' : ''} aria-hidden />
                  {texto}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-3">
          <Sesion />
          <div className="flex items-center justify-between gap-2">
            <EnVivo />
            <BotonTema />
          </div>
          <p className="px-1 text-[11px] leading-snug text-tenue">
            {MODO_DEMO ? 'Datos de prueba en memoria · configura .env.local para usar PostgreSQL.' : 'Conectado a PostgreSQL (Supabase) · los cambios llegan en tiempo real.'}
          </p>
        </div>
      </aside>

      {/* Contenido */}
      <main id="contenido" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-28 pt-4 outline-none sm:px-8 lg:pb-10 lg:pt-8">
        {/* Barra superior (celular) */}
        <div className="mb-5 flex items-center justify-between gap-2 lg:hidden">
          <Logo />
          <div className="flex items-center gap-1.5">
            <EnVivo compacto />
            <button onClick={abrirPaleta} aria-label="Buscar" className="rounded-xl border border-borde bg-panel-2 p-2 text-tenue cursor-pointer">
              <Search size={16} />
            </button>
            <BotonTema />
            <Sesion compacto />
          </div>
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={ubicacion.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="mx-auto max-w-7xl"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Barra inferior (celular) */}
      <nav aria-label="Principal" className="fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-2xl border border-borde bg-panel/90 p-1.5 backdrop-blur-xl lg:hidden">
        {RUTAS.filter((r) => !r.soloEscritorio).map(({ a, texto, corto, icono: Icono }) => (
          <NavLink
            key={a}
            to={a}
            end={a === '/'}
            aria-label={texto}
            className={({ isActive }) =>
              cn('flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px]', isActive ? 'bg-acento/15 text-acento-suave' : 'text-tenue')
            }
          >
            <Icono size={18} aria-hidden />
            <span className="max-w-full truncate">{corto}</span>
          </NavLink>
        ))}
      </nav>

      <Paleta />
    </div>
  )
}
