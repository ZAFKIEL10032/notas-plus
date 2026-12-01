// Notificaciones pequeñas ("toasts"). Pueden traer un botón de acción, por ejemplo "Deshacer".
//   const toast = useToast()
//   toast('Nota guardada')                                   → aviso simple
//   toast('Algo falló', 'error')                             → aviso de error
//   toast('Nota eliminada', 'ok', { texto: 'Deshacer', alPulsar: () => ... })
import { createContext, useCallback, useContext, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, AlertTriangle, Undo2, X } from 'lucide-react'

const Ctx = createContext(() => {})
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }) {
  const [lista, setLista] = useState([])
  const quitar = useCallback((id) => setLista((l) => l.filter((t) => t.id !== id)), [])

  const mostrar = useCallback(
    (texto, tipo = 'ok', accion = null) => {
      const id = Math.random()
      setLista((l) => [...l.slice(-3), { id, texto, tipo, accion }])
      // con acción o error se queda más tiempo, para alcanzar a leerlo o pulsar "Deshacer"
      setTimeout(() => quitar(id), accion ? 8000 : tipo === 'ok' ? 3200 : 6000)
    },
    [quitar],
  )

  return (
    <Ctx.Provider value={mostrar}>
      {children}
      <div aria-live="polite" className="fixed bottom-24 right-4 z-[60] flex flex-col items-end gap-2 lg:bottom-4">
        <AnimatePresence>
          {lista.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              role={t.tipo === 'ok' ? 'status' : 'alert'}
              className="flex max-w-md items-center gap-3 rounded-xl border border-borde bg-panel-2 py-2.5 pl-4 pr-2 text-sm shadow-xl"
            >
              {t.tipo === 'ok' ? <CheckCircle2 size={16} className="shrink-0 text-ok" /> : <AlertTriangle size={16} className="shrink-0 text-mal" />}
              <span className="py-0.5">{t.texto}</span>
              {t.accion && (
                <button
                  onClick={() => {
                    quitar(t.id)
                    t.accion.alPulsar()
                  }}
                  className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-lg bg-acento/15 px-2.5 py-1 text-xs font-semibold text-acento-suave transition hover:bg-acento/25 cursor-pointer"
                >
                  <Undo2 size={13} /> {t.accion.texto}
                </button>
              )}
              <button onClick={() => quitar(t.id)} aria-label="Cerrar aviso" className="shrink-0 rounded-md p-1 text-tenue hover:bg-sutil hover:text-texto cursor-pointer">
                <X size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}
