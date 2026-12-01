// Componentes visuales reutilizables (estilo inspirado en shadcn/ui)
import { useEffect, useId, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import clsx from 'clsx'

export const cn = clsx

export function Card({ className, children, titulo, accion, subtitulo, ...props }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className={cn(
        'relative rounded-2xl border border-borde bg-panel/80 p-5 backdrop-blur-sm shadow-[0_1px_0_0_#ffffff0a_inset]',
        className,
      )}
      {...props}
    >
      {(titulo || accion) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {titulo && <h3 className="text-sm font-semibold text-texto">{titulo}</h3>}
            {subtitulo && <p className="mt-0.5 text-xs text-tenue">{subtitulo}</p>}
          </div>
          {accion}
        </header>
      )}
      {children}
    </motion.section>
  )
}

export function Button({ variante = 'primario', className, children, ...props }) {
  if (props.title && !props['aria-label']) props = { ...props, 'aria-label': props.title }
  const estilos = {
    primario: 'bg-acento text-white hover:bg-violet-500 shadow-[0_0_24px_-6px_#8b5cf6]',
    secundario: 'bg-panel-2 text-texto border border-borde hover:bg-sutil-2',
    fantasma: 'text-tenue hover:text-texto hover:bg-sutil',
    peligro: 'bg-mal/15 text-mal border border-mal/30 hover:bg-mal/25',
  }
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        estilos[variante],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

const campo =
  'w-full rounded-xl border border-borde bg-panel-2 px-3 py-2 text-sm text-texto placeholder:text-tenue/70 outline-none transition focus:border-acento focus:ring-2 focus:ring-acento/30'

export const Input = ({ className, ...p }) => <input className={cn(campo, className)} {...p} />

export const Select = ({ className, children, ...p }) => (
  <select className={cn(campo, 'cursor-pointer', className)} {...p}>
    {children}
  </select>
)

export function Field({ label, error, children, ayuda }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-tenue">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-mal">{error}</span> : ayuda && <span className="mt-1 block text-xs text-tenue">{ayuda}</span>}
    </label>
  )
}

export function Badge({ tono = 'neutro', children, className }) {
  const tonos = {
    neutro: 'bg-sutil text-tenue border-borde',
    ok: 'bg-ok/10 text-ok border-ok/25',
    mal: 'bg-mal/10 text-mal border-mal/25',
    acento: 'bg-acento/15 text-acento-suave border-acento/30',
    aviso: 'bg-aviso/10 text-aviso border-aviso/25',
  }
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium', tonos[tono], className)}>
      {children}
    </span>
  )
}

export const EstadoBadge = ({ estado }) => <Badge tono={estado === 'Aprobado' ? 'ok' : 'mal'}>{estado}</Badge>

export const Skeleton = ({ className }) => <div className={cn('animate-pulse rounded-xl bg-sutil', className)} />

// Ventana modal accesible: Esc cierra, el foco entra al abrir, Tab no se escapa
// del diálogo y, al cerrar, el foco vuelve al botón que la abrió.
export function Modal({ abierto, onCerrar, titulo, children, ancho = 'max-w-lg' }) {
  const caja = useRef(null)
  const idTitulo = useId()
  const cerrar = useRef(onCerrar)
  cerrar.current = onCerrar

  useEffect(() => {
    if (!abierto) return
    const anterior = document.activeElement
    const enfocables = () =>
      [...(caja.current?.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])].filter(
        (el) => !el.disabled && el.offsetParent !== null,
      )
    // enfoca el primer campo (o el primer botón que no sea "cerrar")
    const t = setTimeout(() => {
      const lista = enfocables()
      ;(lista.find((el) => el.matches('input, select, textarea')) || lista[1] || lista[0])?.focus()
    }, 60)
    const teclas = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        cerrar.current()
      } else if (e.key === 'Tab') {
        const lista = enfocables()
        if (!lista.length) return
        const [primero, ultimo] = [lista[0], lista[lista.length - 1]]
        if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus() }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus() }
      }
    }
    const nodo = caja.current
    nodo?.addEventListener('keydown', teclas)
    return () => {
      clearTimeout(t)
      nodo?.removeEventListener('keydown', teclas)
      if (anterior instanceof HTMLElement) anterior.focus()
    }
  }, [abierto])

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onCerrar}
        >
          <motion.div
            ref={caja}
            role="dialog"
            aria-modal="true"
            aria-labelledby={idTitulo}
            className={cn('max-h-[90vh] w-full overflow-auto rounded-2xl border border-borde bg-panel p-6 shadow-2xl', ancho)}
            initial={{ scale: 0.96, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 10 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id={idTitulo} className="text-lg font-semibold">{titulo}</h2>
              <button onClick={onCerrar} aria-label="Cerrar" className="rounded-lg p-1 text-tenue hover:bg-sutil hover:text-texto cursor-pointer">
                <X size={18} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function PageHeader({ titulo, descripcion, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{titulo}</h1>
        {descripcion && <p className="mt-1 max-w-2xl text-sm text-tenue">{descripcion}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end">{children}</div>}
    </div>
  )
}

export function ErrorCaja({ mensaje }) {
  return <div className="rounded-xl border border-mal/30 bg-mal/10 p-4 text-sm text-mal">⚠ {mensaje}</div>
}

// Bloque de "Concepto clave" para la defensa
export function Concepto({ titulo, children }) {
  return (
    <div className="rounded-xl border border-acento/25 bg-acento/5 p-4 text-sm leading-relaxed">
      <span className="font-semibold text-acento-suave">📌 {titulo}: </span>
      <span className="text-texto/90">{children}</span>
    </div>
  )
}
