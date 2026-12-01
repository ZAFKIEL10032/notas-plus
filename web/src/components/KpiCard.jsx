// Tarjeta de indicador.
//  · Al aparecer, el número "cuenta" desde 0.
//  · Si después cambia (por ejemplo, porque otro docente editó una nota), el número
//    se anima desde el valor anterior, la tarjeta destella en verde (sube) o rojo (baja)
//    y muestra la diferencia durante unos segundos.
import { useEffect, useRef, useState } from 'react'
import { animate, motion, AnimatePresence } from 'motion/react'
import { ArrowUp, ArrowDown } from 'lucide-react'
import { cn } from './ui'
import { fmt, fmtDelta } from '@/lib/formato'

function Contador({ valor, decimales = 0 }) {
  const [v, setV] = useState(0)
  const desde = useRef(0)
  useEffect(() => {
    const control = animate(desde.current, valor ?? 0, { duration: 1.1, ease: 'easeOut', onUpdate: setV })
    desde.current = valor ?? 0
    return () => control.stop()
  }, [valor])
  return fmt(v, decimales)
}

export default function KpiCard({ titulo, valor, decimales = 0, sufijo = '', icono: Icono, detalle, tono = 'acento', indice = 0, mayorEsMejor = true, contexto = '' }) {
  const tonos = {
    acento: 'from-acento/25 text-acento-suave',
    cian: 'from-acento-2/20 text-acento-2',
    ok: 'from-ok/20 text-ok',
    aviso: 'from-aviso/20 text-aviso',
  }
  const previo = useRef(valor)
  const contextoPrevio = useRef(contexto)
  const [cambio, setCambio] = useState(null) // { delta, clave }

  // "contexto" = filtros activos. Al cambiar el filtro, el próximo valor que llegue
  // es el del nuevo filtro (no un cambio en los datos), así que no debe destellar.
  const ignorarSiguiente = useRef(false)
  useEffect(() => {
    if (contextoPrevio.current !== contexto) {
      contextoPrevio.current = contexto
      ignorarSiguiente.current = true
      // por si el nuevo filtro da exactamente el mismo valor (no llegaría ningún cambio)
      const t = setTimeout(() => (ignorarSiguiente.current = false), 3000)
      return () => clearTimeout(t)
    }
  }, [contexto])

  useEffect(() => {
    if (valor == null) return
    const antes = previo.current
    previo.current = valor
    if (antes == null || antes === valor) return
    if (ignorarSiguiente.current) {
      ignorarSiguiente.current = false
      return
    }
    setCambio({ delta: valor - antes, clave: Date.now() })
    const t = setTimeout(() => setCambio(null), 4500)
    return () => clearTimeout(t)
  }, [valor])

  const bueno = cambio && (cambio.delta > 0) === mayorEsMejor

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: indice * 0.07, duration: 0.4 }}
      className="relative rounded-2xl border border-borde bg-panel/80 p-5"
    >
      {/* capa del destello: cambia de "key" para reiniciar la animación sin rehacer la tarjeta */}
      {cambio && <span key={cambio.clave} aria-hidden className={cn('pointer-events-none absolute inset-0 rounded-2xl', bueno ? 'destello-sube' : 'destello-baja')} />}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        <div className={cn('absolute -right-8 -top-8 h-28 w-28 rounded-full bg-gradient-to-br to-transparent blur-2xl', tonos[tono])} />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-tenue">{titulo}</span>
        {Icono && (
          <span className={cn('rounded-lg bg-sutil p-2', tonos[tono].split(' ')[1])}>
            <Icono size={16} aria-hidden />
          </span>
        )}
      </div>
      <div className="num mt-3 flex items-baseline gap-2 text-3xl font-semibold tracking-tight">
        <span>
          <Contador valor={valor} decimales={decimales} />
          <span className="ml-0.5 text-lg text-tenue">{sufijo}</span>
        </span>
        <AnimatePresence>
          {cambio && (
            <motion.span
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold', bueno ? 'bg-ok/15 text-ok' : 'bg-mal/15 text-mal')}
            >
              {cambio.delta > 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
              {fmtDelta(cambio.delta, decimales)}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      {detalle && <p className="mt-1 text-xs text-tenue">{detalle}</p>}
    </motion.div>
  )
}
