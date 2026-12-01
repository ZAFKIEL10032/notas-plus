// Controles de filtro compartidos: chips de grupo y selector de "fuente" de notas
import { cn } from './ui'
import { FUENTES } from '@/lib/fuentes'

export function ChipsGrupo({ grupos = [], valor, onCambiar, etiqueta = 'Filtrar por grupo' }) {
  return (
    <div role="group" aria-label={etiqueta} className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {[{ id_grupo: null, paralelo: null }, ...grupos].map((g) => (
        <button
          key={g.id_grupo ?? 'todos'}
          aria-pressed={valor === g.id_grupo}
          onClick={() => onCambiar(g.id_grupo)}
          className={cn(
            'shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer',
            valor === g.id_grupo ? 'border-acento bg-acento/15 text-acento-suave' : 'border-borde text-tenue hover:border-acento/40 hover:text-texto',
          )}
        >
          {g.id_grupo ? `Paralelo ${g.paralelo}` : 'Todos los grupos'}
        </button>
      ))}
    </div>
  )
}

// Control segmentado: Nota final | Exámenes | Prácticas
export function SelectorFuente({ valor, onCambiar, opciones = FUENTES }) {
  return (
    <div role="radiogroup" aria-label="Qué notas analizar" className="inline-flex shrink-0 rounded-xl border border-borde bg-panel-2 p-0.5">
      {opciones.map((f) => (
        <button
          key={f.id}
          role="radio"
          aria-checked={valor === f.id}
          title={f.detalle}
          onClick={() => onCambiar(f.id)}
          className={cn(
            'rounded-[10px] px-3 py-1 text-xs font-medium transition cursor-pointer',
            valor === f.id ? 'bg-acento text-white shadow' : 'text-tenue hover:text-texto',
          )}
        >
          {f.nombre}
        </button>
      ))}
    </div>
  )
}
