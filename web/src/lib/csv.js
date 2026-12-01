// =====================================================================
//  csv.js · Leer y validar archivos de importación de notas
//  Acepta separador coma (,) o punto y coma (;) — Excel en español usa ";" —,
//  decimales con punto o coma y fechas AAAA-MM-DD o DD/MM/AAAA.
// =====================================================================

export const FORMATOS = {
  examen: {
    nombre: 'notas de exámenes',
    columnas: ['matricula', 'nro_examen', 'nota'],
  },
  practica: {
    nombre: 'notas de prácticas',
    columnas: ['matricula', 'cod_practica', 'fecha', 'nota'],
  },
}

// Convierte el texto de un CSV en filas (arreglos de celdas)
export function parsearCSV(texto) {
  const limpio = texto.replace(/^﻿/, '') // quita el BOM que agrega Excel
  const primera = limpio.split(/\r?\n/)[0] || ''
  const sep = (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ';' : ','
  const filas = []
  let fila = []
  let celda = ''
  let enComillas = false
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i]
    if (enComillas) {
      if (c === '"' && limpio[i + 1] === '"') { celda += '"'; i++ }
      else if (c === '"') enComillas = false
      else celda += c
    } else if (c === '"') enComillas = true
    else if (c === sep) { fila.push(celda); celda = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i++
      fila.push(celda); filas.push(fila); fila = []; celda = ''
    } else celda += c
  }
  if (celda !== '' || fila.length) { fila.push(celda); filas.push(fila) }
  return filas.filter((f) => f.some((x) => x.trim() !== ''))
}

const normalizar = (s) =>
  String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_')

const numero = (s) => {
  const t = String(s ?? '').trim().replace(',', '.')
  return t === '' ? NaN : Number(t)
}

// "2026-08-14" o "14/08/2026" → "2026-08-14" (o null si no es válida)
const fechaISO = (s) => {
  const t = String(s ?? '').trim()
  let a, m, d
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(t)) [a, m, d] = t.split('-').map(Number)
  else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(t)) [d, m, a] = t.split('/').map(Number)
  else return null
  const f = new Date(Date.UTC(a, m - 1, d))
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null
  return f.toISOString().slice(0, 10)
}

/**
 * Valida cada fila contra lo que existe en la base.
 * tipo: 'examen' | 'practica' · alumnos: lista de alumnos · catalogo: { examenes, practicas }
 */
export function validarFilas(tipo, filas, alumnos, catalogo) {
  const { columnas } = FORMATOS[tipo]
  if (filas.length < 2) return { error: 'El archivo está vacío o solo tiene encabezados.' }
  const enc = filas[0].map(normalizar)
  const faltan = columnas.filter((c) => !enc.includes(c))
  if (faltan.length) return { error: `Faltan columnas: ${faltan.join(', ')}. Descarga la plantilla para ver el formato.` }
  const idx = Object.fromEntries(columnas.map((c) => [c, enc.indexOf(c)]))

  const porMatricula = new Map(alumnos.map((a) => [a.matricula.toUpperCase(), a]))
  const evaluaciones = new Map(
    (tipo === 'examen' ? catalogo.examenes : catalogo.practicas).map((x) => [(tipo === 'examen' ? x.nro_examen : x.cod_practica).toUpperCase(), x]),
  )
  const vistos = new Set()

  const resultado = filas.slice(1).map((f, i) => {
    const errores = []
    const matricula = String(f[idx.matricula] ?? '').trim().toUpperCase()
    const alumno = porMatricula.get(matricula)
    if (!alumno) errores.push(`matrícula "${matricula || '(vacía)'}" no existe`)

    const codCol = tipo === 'examen' ? 'nro_examen' : 'cod_practica'
    const cod = String(f[idx[codCol]] ?? '').trim().toUpperCase()
    const evaluacion = evaluaciones.get(cod)
    if (!evaluacion) errores.push(`${tipo === 'examen' ? 'examen' : 'práctica'} "${cod || '(vacío)'}" no existe`)

    const nota = numero(f[idx.nota])
    if (Number.isNaN(nota)) errores.push('la nota no es un número')
    else if (nota < 0 || nota > 100) errores.push('nota fuera de 0–100')

    let fecha = null
    if (tipo === 'practica') {
      fecha = fechaISO(f[idx.fecha])
      if (!fecha) errores.push('fecha no válida (use AAAA-MM-DD o DD/MM/AAAA)')
    }

    const clave = `${matricula}|${cod}|${fecha ?? ''}`
    if (alumno && evaluacion) {
      if (vistos.has(clave)) errores.push('fila repetida en el archivo')
      vistos.add(clave)
    }

    return {
      linea: i + 2,
      alumno: alumno ? alumno.nombre : matricula,
      evaluacion: evaluacion ? (tipo === 'examen' ? `Examen ${cod}` : `${cod} · ${evaluacion.titulo}`) : cod,
      nota,
      datos:
        alumno && evaluacion && !errores.length
          ? tipo === 'examen'
            ? { matricula: alumno.matricula, nro_examen: evaluacion.nro_examen, nota }
            : { matricula: alumno.matricula, cod_practica: evaluacion.cod_practica, fecha, nota }
          : null,
      errores,
    }
  })
  return { filas: resultado }
}

// Plantilla de ejemplo para descargar
export function plantillaCSV(tipo, alumnos = [], catalogo = {}) {
  const a = alumnos.slice(0, 2).map((x) => x.matricula)
  while (a.length < 2) a.push(`MAT-00000${a.length + 1}`)
  const filas =
    tipo === 'examen'
      ? a.map((m, i) => [m, catalogo.examenes?.[0]?.nro_examen ?? 'E01', 70 + i * 5])
      : a.map((m, i) => [m, catalogo.practicas?.[0]?.cod_practica ?? 'P01', '2026-08-14', 65 + i * 5])
  return '﻿' + [FORMATOS[tipo].columnas.join(';'), ...filas.map((f) => f.join(';'))].join('\n')
}

export function descargar(nombre, contenido, tipo = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre })
  a.click()
  URL.revokeObjectURL(url)
}

// Convierte filas de objetos a CSV listo para Excel (; y coma decimal)
export function aCSV(filas, columnas) {
  const celda = (v) => (typeof v === 'number' ? String(v).replace('.', ',') : `"${String(v ?? '').replace(/"/g, '""')}"`)
  return '﻿' + [columnas.join(';'), ...filas.map((f) => columnas.map((c) => celda(f[c])).join(';'))].join('\n')
}
