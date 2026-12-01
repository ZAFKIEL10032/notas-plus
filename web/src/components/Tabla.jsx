// Piezas compartidas de las tablas: encabezado ordenable, paginación, buscador y confirmación
import { useMemo, useState } from 'react'
import { ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronRight, Search, Loader2 } from 'lucide-react'
import { Modal, Button, Input, cn } from './ui'

// Ordena y pagina una lista. "valorDe" permite ordenar por columnas calculadas.
export function useTabla(filas, { porPagina = 15, inicial = null, valorDe = (f, k) => f[k] } = {}) {
  const [orden, setOrden] = useState(inicial) // { col, asc }
  const [pagina, setPagina] = useState(0)
  const ordenadas = useMemo(() => {
    if (!filas) return []
    if (!orden) return filas
    const signo = orden.asc ? 1 : -1
    return [...filas].sort((a, b) => {
      const x = valorDe(a, orden.col)
      const y = valorDe(b, orden.col)
      if (x == null) return 1
      if (y == null) return -1
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es')) * signo
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas, orden])
  const paginas = Math.max(1, Math.ceil(ordenadas.length / porPagina))
  const actual = Math.min(pagina, paginas - 1)
  return {
    visibles: ordenadas.slice(actual * porPagina, (actual + 1) * porPagina),
    total: ordenadas.length,
    pagina: actual,
    paginas,
    setPagina,
    orden,
    ordenarPor: (col) => {
      setOrden((o) => (o?.col === col ? (o.asc ? { col, asc: false } : null) : { col, asc: true }))
      setPagina(0)
    },
    reiniciar: () => setPagina(0),
  }
}

export function Th({ col, tabla, children, className, alinear = 'left' }) {
  const activo = tabla.orden?.col === col
  const Icono = !activo ? ArrowUpDown : tabla.orden.asc ? ArrowUp : ArrowDown
  return (
    <th
      scope="col"
      aria-sort={activo ? (tabla.orden.asc ? 'ascending' : 'descending') : 'none'}
      className={cn('px-3 py-2.5 font-medium', alinear === 'right' && 'text-right', className)}
    >
      <button
        onClick={() => tabla.ordenarPor(col)}
        className={cn('inline-flex items-center gap-1 rounded transition hover:text-texto cursor-pointer', activo && 'text-acento-suave', alinear === 'right' && 'flex-row-reverse')}
      >
        {children}
        <Icono size={12} aria-hidden className={activo ? '' : 'opacity-40'} />
      </button>
    </th>
  )
}

export function Paginacion({ tabla, unidad = 'filas' }) {
  if (tabla.total === 0) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t border-borde px-3 py-2.5 text-xs text-tenue">
      <span className="num">{tabla.total} {unidad}</span>
      <div className="flex items-center gap-1">
        <button aria-label="Página anterior" disabled={tabla.pagina === 0} onClick={() => tabla.setPagina(tabla.pagina - 1)} className="rounded-lg p-1.5 hover:bg-sutil disabled:opacity-30 cursor-pointer">
          <ChevronLeft size={15} />
        </button>
        <span className="num px-1">{tabla.pagina + 1} / {tabla.paginas}</span>
        <button aria-label="Página siguiente" disabled={tabla.pagina >= tabla.paginas - 1} onClick={() => tabla.setPagina(tabla.pagina + 1)} className="rounded-lg p-1.5 hover:bg-sutil disabled:opacity-30 cursor-pointer">
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}

export function Buscador({ valor, onCambiar, placeholder = 'Buscar…', className }) {
  return (
    <div className={cn('relative', className)}>
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tenue" aria-hidden />
      <Input type="search" aria-label={placeholder} placeholder={placeholder} value={valor} onChange={(e) => onCambiar(e.target.value)} className="pl-9" />
    </div>
  )
}

// Ventana de confirmación para acciones destructivas
export function Confirmar({ abierto, titulo, children, textoBoton = 'Eliminar', onConfirmar, onCerrar }) {
  const [trabajando, setTrabajando] = useState(false)
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={titulo}>
      <div className="text-sm text-tenue">{children}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variante="secundario" onClick={onCerrar}>Cancelar</Button>
        <Button
          variante="peligro"
          disabled={trabajando}
          onClick={async () => {
            setTrabajando(true)
            try { await onConfirmar() } finally { setTrabajando(false) }
          }}
        >
          {trabajando && <Loader2 size={15} className="animate-spin" />} {textoBoton}
        </Button>
      </div>
    </Modal>
  )
}
