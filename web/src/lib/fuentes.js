// Las tres "fuentes" de notas que se pueden analizar (igual que el parámetro p_fuente de SQL)
export const FUENTES = [
  { id: 'final', nombre: 'Nota final', detalle: '60 % exámenes + 40 % prácticas · una por alumno' },
  { id: 'examenes', nombre: 'Exámenes', detalle: 'cada nota de examen' },
  { id: 'practicas', nombre: 'Prácticas', detalle: 'mejor intento de cada práctica' },
]
export const nombreFuente = (id) => FUENTES.find((f) => f.id === id)?.nombre ?? id

export const DIFICULTADES = [
  { id: 'facil', nombre: 'Fácil' },
  { id: 'medio', nombre: 'Medio' },
  { id: 'dificil', nombre: 'Difícil' },
]
export const nombreDificultad = (id) => DIFICULTADES.find((d) => d.id === id)?.nombre ?? id
export const MODALIDADES = [
  { id: 'individual', nombre: 'Individual' },
  { id: 'grupal', nombre: 'Grupal' },
]
export const nombreModalidad = (id) => MODALIDADES.find((d) => d.id === id)?.nombre ?? id

// Fecha "2026-08-14" → "14 ago 2026" (sin desfase de zona horaria)
export const fmtFecha = (iso) => {
  if (!iso) return '—'
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  return `${d} ${meses.at(m - 1)} ${a}`
}
