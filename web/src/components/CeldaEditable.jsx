// Celda de tabla que se edita en el lugar: clic (o Enter) para editar,
// Enter o salir del campo para guardar, Esc para cancelar.
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from './ui'
import { fmt } from '@/lib/formato'

export default function CeldaEditable({ valor, max = 100, etiqueta, onGuardar, editable = true, sufijo = '', className }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const input = useRef(null)
  // Evita guardar dos veces: Enter guarda y, al desactivarse el campo, el navegador
  // dispara también "blur"; con esta marca el segundo intento se ignora.
  const enCurso = useRef(false)

  useEffect(() => {
    if (editando) input.current?.select()
  }, [editando])

  if (!editable)
    return <span className={className}>{fmt(valor)}{sufijo}</span>

  const empezar = () => {
    enCurso.current = false
    setTexto(String(valor ?? '').replace('.', ','))
    setEditando(true)
  }

  const numero = Number(texto.replace(',', '.'))
  const invalido = texto.trim() === '' || Number.isNaN(numero) || numero < 0 || numero > max

  const confirmar = async () => {
    if (enCurso.current) return
    if (invalido || numero === Number(valor)) return setEditando(false)
    enCurso.current = true
    setGuardando(true)
    try {
      await onGuardar(numero)
    } finally {
      enCurso.current = false
      setGuardando(false)
      setEditando(false)
    }
  }

  if (editando)
    return (
      <span className="relative inline-flex items-center">
        <input
          ref={input}
          inputMode="decimal"
          aria-label={`${etiqueta} (0 a ${max})`}
          aria-invalid={invalido}
          value={texto}
          disabled={guardando}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={confirmar}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); confirmar() }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); enCurso.current = true; setEditando(false); setTimeout(() => (enCurso.current = false)) }
          }}
          className={cn(
            'num w-16 rounded-lg border bg-panel-2 px-2 py-1 text-right text-sm outline-none',
            invalido ? 'border-mal ring-2 ring-mal/30' : 'border-acento ring-2 ring-acento/30',
          )}
        />
        {guardando && <Loader2 size={13} className="absolute -right-5 animate-spin text-tenue" />}
      </span>
    )

  return (
    <button
      type="button"
      onClick={empezar}
      title={`Clic para editar ${etiqueta}`}
      aria-label={`${etiqueta}: ${fmt(valor)}. Pulsa para editar`}
      className={cn(
        'num -mx-1.5 rounded-md border border-transparent px-1.5 py-0.5 transition hover:border-borde hover:bg-sutil cursor-text',
        className,
      )}
    >
      {fmt(valor)}{sufijo}
    </button>
  )
}
