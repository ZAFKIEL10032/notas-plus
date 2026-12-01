// Formato de números al estilo boliviano: coma decimal (56,34) y punto de miles (1.234)
const cache = new Map()
const formateador = (min, max) => {
  const k = `${min}-${max}`
  if (!cache.has(k)) cache.set(k, new Intl.NumberFormat('es-BO', { minimumFractionDigits: min, maximumFractionDigits: max }))
  return cache.get(k)
}

/**
 * fmt(56.3)        → "56,3"     (hasta 2 decimales, sin ceros de relleno)
 * fmt(56.3, 2)     → "56,30"    (exactamente 2 decimales)
 * fmt(null)        → "—"
 */
export function fmt(valor, decimales) {
  if (valor === null || valor === undefined || valor === '' || Number.isNaN(Number(valor))) return '—'
  const n = Number(valor)
  return decimales === undefined ? formateador(0, 2).format(n) : formateador(decimales, decimales).format(n)
}

// Porcentaje: fmtPct(66.3) → "66,3 %"
export const fmtPct = (valor, decimales = 1) => (valor == null ? '—' : `${fmt(valor, decimales)} %`)

// Diferencia con signo: fmtDelta(2.5) → "+2,5"
export const fmtDelta = (valor, decimales) => (valor == null ? '—' : `${Number(valor) > 0 ? '+' : ''}${fmt(valor, decimales)}`)

// Parte un nombre largo en dos líneas para los ejes de los gráficos, sin dejar
// sola una palabra corta ("Programación I" se queda en una línea; "Bases de Datos" → "Bases / de Datos")
export function partirEtiqueta(texto) {
  const v = String(texto)
  if (v.length <= 12) return v
  const palabras = v.split(' ')
  if (palabras.length < 2 || palabras[palabras.length - 1].length <= 2) return v
  return `${palabras[0]}\n${palabras.slice(1).join(' ')}`
}
