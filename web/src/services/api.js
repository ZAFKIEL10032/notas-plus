// Punto único de acceso a los datos.
// Las páginas SIEMPRE usan "api" y nunca hablan directo con Supabase:
// así se puede cambiar de base (o usar el modo demo) sin tocar las páginas.
import { MODO_DEMO } from '@/lib/supabase'
import { supabaseAdapter } from './supabaseAdapter'

// Con Supabase, además del Realtime, avisamos localmente después de cada
// escritura: así la pantalla se actualiza aunque Realtime no esté activo.
const oyentes = new Set()
const ESCRITURAS = [
  'guardarAlumno', 'eliminarAlumno',
  'guardarNotaExamen', 'eliminarNotaExamen', 'importarNotasExamen',
  'guardarNotaPractica', 'eliminarNotaPractica', 'importarNotasPractica',
  'guardarGrupo', 'eliminarGrupo', 'guardarExamen', 'eliminarExamen',
  'guardarPractica', 'eliminarPractica', 'guardarProfesor', 'eliminarProfesor',
]

const conAviso = Object.fromEntries(
  Object.entries(supabaseAdapter).map(([nombre, fn]) => [
    nombre,
    ESCRITURAS.includes(nombre)
      ? async (...args) => {
          const res = await fn(...args)
          oyentes.forEach((f) => f())
          return res
        }
      : fn,
  ]),
)
conAviso.suscribir = (fn) => {
  oyentes.add(fn)
  const quitarRealtime = supabaseAdapter.suscribir(fn)
  return () => {
    oyentes.delete(fn)
    quitarRealtime()
  }
}

// El modo demo (y sus 200 estudiantes de prueba) solo se descarga si de verdad se usa
export const api = MODO_DEMO ? (await import('./demoAdapter')).demoAdapter : conAviso
export { MODO_DEMO }
