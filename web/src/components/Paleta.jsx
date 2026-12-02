// Buscador global (Ctrl+K / ⌘K): ir a una página, abrir la ficha de un alumno o
// ejecutar acciones rápidas, todo con el teclado.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Search, CornerDownLeft, LayoutDashboard, Users, ClipboardList, BarChart3, TrendingUp, FlaskConical, Sun, Moon, LogIn, LogOut, UserRound, Library, Database } from 'lucide-react'
import { api } from '@/services/api'
import { useFicha } from '@/context/FichaContext'
import { useTema } from '@/context/TemaContext'
import { useAuth } from '@/context/AuthContext'
import { cn } from './ui'

const PAGINAS = [
  { a: '/', texto: 'Dashboard', icono: LayoutDashboard },
  { a: '/alumnos', texto: 'Alumnos', icono: Users },
  { a: '/evaluaciones', texto: 'Evaluaciones · exámenes', icono: ClipboardList },
  { a: '/evaluaciones?tab=practicas', texto: 'Evaluaciones · prácticas', icono: ClipboardList },
  { a: '/catalogo', texto: 'Catálogo (grupos, exámenes, prácticas, profesores)', icono: Library },
  { a: '/modelo', texto: 'Modelo de datos (diagrama entidad-relación)', icono: Database },
  { a: '/analisis', texto: 'Análisis estadístico', icono: BarChart3 },
  { a: '/prediccion', texto: 'Predicción (regresión)', icono: TrendingUp },
  { a: '/sql', texto: 'Laboratorio SQL', icono: FlaskConical },
]

const sinTildes = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

// Cualquier botón puede abrir el buscador con: window.dispatchEvent(new Event('abrir-paleta'))
export const abrirPaleta = () => window.dispatchEvent(new Event('abrir-paleta'))

export default function Paleta() {
  const [abierta, setAbierta] = useState(false)
  const [q, setQ] = useState('')
  const [activo, setActivo] = useState(0)
  const [alumnos, setAlumnos] = useState(null)
  const navegar = useNavigate()
  const { abrirFicha } = useFicha()
  const { tema, alternar } = useTema()
  const { usuario, modoDemo, cerrarSesion } = useAuth()
  const input = useRef(null)
  const lista = useRef(null)

  // Atajos de teclado globales
  useEffect(() => {
    const teclas = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setAbierta((v) => !v)
      }
    }
    const abrir = () => setAbierta(true)
    window.addEventListener('keydown', teclas)
    window.addEventListener('abrir-paleta', abrir)
    return () => {
      window.removeEventListener('keydown', teclas)
      window.removeEventListener('abrir-paleta', abrir)
    }
  }, [])

  // Al abrir: limpiar, enfocar y traer la lista de alumnos actualizada
  useEffect(() => {
    if (!abierta) return
    setQ('')
    setActivo(0)
    const t = setTimeout(() => input.current?.focus(), 30)
    let vivo = true
    api.getAlumnos().then((e) => vivo && setAlumnos(e)).catch(() => vivo && setAlumnos((x) => x ?? []))
    return () => {
      vivo = false
      clearTimeout(t)
    }
  }, [abierta])

  const cerrar = () => setAbierta(false)

  const items = useMemo(() => {
    const t = sinTildes(q.trim())
    const coincide = (s) => !t || sinTildes(s).includes(t)
    const acciones = [
      { grupo: 'Acciones', texto: tema === 'oscuro' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro', icono: tema === 'oscuro' ? Sun : Moon, hacer: alternar },
      ...(modoDemo ? [] : usuario
        ? [{ grupo: 'Acciones', texto: 'Cerrar sesión', icono: LogOut, hacer: cerrarSesion }]
        : [{ grupo: 'Acciones', texto: 'Iniciar sesión docente', icono: LogIn, hacer: () => navegar('/login') }]),
    ]
    const pags = PAGINAS.filter((p) => coincide(p.texto)).map((p) => ({ grupo: 'Páginas', texto: p.texto, icono: p.icono, hacer: () => navegar(p.a) }))
    const ests = t
      ? (alumnos ?? [])
          .filter((e) => coincide(`${e.matricula} ${e.nombre} ${e.ci}`))
          .slice(0, 8)
          .map((e) => ({ grupo: 'Alumnos', texto: e.nombre, detalle: `${e.matricula} · paralelo ${e.paralelo}`, icono: UserRound, hacer: () => abrirFicha(e.matricula) }))
      : []
    return [...ests, ...pags, ...acciones.filter((a) => coincide(a.texto))]
  }, [q, alumnos, tema, usuario, modoDemo, alternar, cerrarSesion, navegar, abrirFicha])

  useEffect(() => setActivo(0), [q])
  useEffect(() => {
    lista.current?.querySelector(`[data-i="${activo}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activo])

  const ejecutar = (item) => {
    cerrar()
    item?.hacer()
  }

  const teclado = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivo((a) => Math.min(a + 1, items.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); ejecutar(items[activo]) }
    else if (e.key === 'Escape') cerrar()
  }

  let grupoAnterior = null
  return (
    <AnimatePresence>
      {abierta && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/50 p-4 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={cerrar}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Buscador"
            initial={{ y: -12, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -12, scale: 0.98 }}
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-borde bg-panel shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-borde px-4">
              <Search size={18} className="text-tenue" aria-hidden />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={teclado}
                placeholder="Busca un alumno (nombre, matrícula o CI), una página o una acción…"
                aria-label="Buscar"
                aria-controls="paleta-lista"
                aria-activedescendant={items[activo] ? `paleta-${activo}` : undefined}
                className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-tenue focus-visible:outline-none"
              />
              <kbd className="rounded-md border border-borde px-1.5 py-0.5 text-[11px] text-tenue">Esc</kbd>
            </div>
            <ul ref={lista} id="paleta-lista" role="listbox" className="max-h-[50vh] overflow-auto p-2">
              {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-tenue">{alumnos ? 'Sin resultados' : 'Cargando…'}</li>}
              {items.map((it, i) => {
                const titulo = it.grupo !== grupoAnterior ? it.grupo : null
                grupoAnterior = it.grupo
                return (
                  <li key={`${it.grupo}-${it.texto}-${i}`} role="presentation">
                    {titulo && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-tenue">{titulo}</p>}
                    <div
                      id={`paleta-${i}`}
                      data-i={i}
                      role="option"
                      aria-selected={i === activo}
                      onMouseEnter={() => setActivo(i)}
                      onClick={() => ejecutar(it)}
                      className={cn('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm', i === activo ? 'bg-acento/15 text-texto' : 'text-texto/90')}
                    >
                      <it.icono size={16} className={i === activo ? 'text-acento-suave' : 'text-tenue'} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{it.texto}</span>
                        {it.detalle && <span className="block truncate text-xs text-tenue">{it.detalle}</span>}
                      </span>
                      {i === activo && <CornerDownLeft size={14} className="text-tenue" aria-hidden />}
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="flex gap-4 border-t border-borde px-4 py-2 text-[11px] text-tenue">
              <span><kbd>↑</kbd> <kbd>↓</kbd> moverse</span>
              <span><kbd>Enter</kbd> abrir</span>
              <span><kbd>Ctrl</kbd>+<kbd>K</kbd> abrir/cerrar</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
