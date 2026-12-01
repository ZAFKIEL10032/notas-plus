// Botón "Ver SQL": abre la consulta que produce ese gráfico
import { useState } from 'react'
import { Database } from 'lucide-react'
import { Modal } from './ui'
import { SQL } from '@/lib/sqlSnippets'

export function BloqueSQL({ codigo }) {
  return (
    <pre className="overflow-auto rounded-xl border border-borde bg-[#0d0d14] p-4 text-[12.5px] leading-relaxed text-[#cffafe]">
      <code>{codigo}</code>
    </pre>
  )
}

export default function SqlButton({ clave }) {
  const [abierto, setAbierto] = useState(false)
  const s = SQL[clave]
  return (
    <>
      <button
        onClick={() => setAbierto(true)}
        className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-borde px-2 py-1 text-[11px] font-medium text-tenue transition hover:border-acento/50 hover:text-acento-suave cursor-pointer"
      >
        <Database size={12} /> Ver SQL
      </button>
      <Modal abierto={abierto} onCerrar={() => setAbierto(false)} titulo={s.titulo} ancho="max-w-2xl">
        <BloqueSQL codigo={s.codigo} />
        <p className="mt-3 text-xs text-tenue">
          Desde la web: <code className="text-acento-suave">{s.llamada}</code>
        </p>
      </Modal>
    </>
  )
}
