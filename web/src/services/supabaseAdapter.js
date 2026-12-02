// =====================================================================
//  supabaseAdapter.js · Conexión REAL con PostgreSQL (Supabase)
//  Cada método lee una vista (from) o llama a una función SQL (rpc).
// =====================================================================
import { supabase } from '@/lib/supabase'

// ------------- Mensajes claros para los errores de PostgreSQL -------------
const MENSAJES_RESTRICCION = {
  alumno_ci_key: 'Ya existe un alumno con ese CI (restricción UNIQUE).',
  alumno_ci_check: 'El CI debe tener solo números (5 a 10 dígitos).',
  alumno_examen_pkey: 'Ese alumno ya tiene nota en ese examen (clave primaria). Edítala desde la tabla.',
  alumno_practica_pkey: 'Ese alumno ya tiene un intento de esa práctica en esa fecha (clave primaria).',
  grupo_pkey: 'Ya existe un grupo con ese código (clave primaria).',
  grupo_paralelo_key: 'Ya existe un grupo con ese paralelo (restricción UNIQUE).',
  grupo_paralelo_check: 'El paralelo debe ser una sola letra mayúscula.',
  grupo_cupo_check: 'El cupo debe ser mayor que 0.',
  examen_pkey: 'Ya existe un examen con ese número (clave primaria).',
  numero_preguntas: 'El número de preguntas debe ser mayor que 0 (restricción CHECK).',
  practica_pkey: 'Ya existe una práctica con ese código (clave primaria).',
  profesor_pkey: 'Ya existe un profesor con ese DNI (clave primaria).',
  profesor_telefono_check: 'El teléfono debe tener 7 u 8 dígitos.',
  nota_examen: 'La nota debe estar entre 0 y 100 (restricción CHECK).',
  nota_practica: 'La nota debe estar entre 0 y 100 (restricción CHECK).',
}

const traducirError = (error) => {
  const msg = error.message || ''
  const restriccion = Object.keys(MENSAJES_RESTRICCION).find((k) => msg.includes(`"${k}"`))
  if (restriccion) return MENSAJES_RESTRICCION[restriccion]
  // Mensajes propios de los triggers (cupo lleno, etc.): ya vienen en español
  if (error.code === '23514' && !msg.includes('violates')) return msg
  if (error.code === '23505') return 'Ya existe un registro con esos datos (restricción UNIQUE).'
  if (error.code === '23514') return 'Hay un valor fuera del rango permitido (restricción CHECK).'
  if (error.code === '23503')
    return msg.includes('update or delete')
      ? 'No se puede borrar: tiene registros relacionados (por ejemplo, un grupo con alumnos o un examen con notas).'
      : 'Se hace referencia a un registro que no existe (clave foránea).'
  if (error.code === '23502') return 'Falta completar un campo obligatorio (NOT NULL).'
  if (error.code === '42501') return 'No tienes permiso para hacer esto: inicia sesión como docente (políticas RLS).'
  if (error.code === 'PGRST202') return 'Falta instalar una función en la base de datos: ejecuta database/00_instalar_todo_supabase.sql en Supabase.'
  if (error.code === 'PGRST204') return `La web intentó guardar una columna que no existe en la tabla: ${msg}`
  return msg
}

// Ejecuta la consulta y lanza el error traducido
const r = async (consulta) => {
  const { data, error } = await consulta
  if (error) {
    const e = new Error(traducirError(error))
    e.code = error.code
    throw e
  }
  return data
}
const uno = async (consulta) => (await r(consulta))[0] ?? null

// Solo las columnas que existen en cada tabla (todo lo demás se descarta)
const COLUMNAS = {
  alumno: ['nombre', 'ci', 'id_grupo'],
  grupo: ['id_grupo', 'paralelo', 'cupo'],
  examen: ['nro_examen', 'nro_preguntas', 'fecha'],
  practica: ['cod_practica', 'titulo', 'grado_dificultad', 'modalidad'],
  profesor: ['dni', 'nombre', 'telefono'],
}
const soloColumnas = (tabla, obj) => Object.fromEntries(COLUMNAS[tabla].filter((c) => obj[c] !== undefined).map((c) => [c, obj[c]]))
const VARIABLES = ['promedio_practicas', 'practicas_realizadas', 'intentos_extra']

// Tiempo real: UN canal compartido; cada parte de la web se anota como oyente
const oyentes = new Set()
let canal = null

export const supabaseAdapter = {
  // ---------------- Catálogos ----------------
  getCatalogos: async () => {
    const [grupos, examenes, practicas, profesores] = await Promise.all([
      r(supabase.from('v_grupos').select('*')),
      r(supabase.from('examen').select('*').order('fecha')),
      r(supabase.from('practica').select('*').order('cod_practica')),
      r(supabase.from('profesor').select('*').order('nombre')),
    ])
    return { grupos, examenes, practicas, profesores }
  },
  getGrupos: () => r(supabase.from('v_grupos').select('*')),
  getProfesores: () => r(supabase.from('v_profesores').select('*').order('nombre')),
  getProfesorPractica: () => r(supabase.from('profesor_practica').select('*')),

  // ---------------- Estadística ----------------
  getKpisGenerales: () => r(supabase.from('v_kpis_generales').select('*').single()),
  getKpis: (grupo = null, fuente = 'final') => uno(supabase.rpc('fn_kpis', { p_grupo: grupo, p_fuente: fuente })),
  getResumenExamen: (grupo = null) => r(supabase.rpc('fn_resumen_examen', { p_grupo: grupo })),
  getResumenGrupo: (fuente = 'final') => r(supabase.rpc('fn_resumen_grupo', { p_fuente: fuente })),
  getResumenPractica: () => r(supabase.from('v_resumen_practica').select('*')),
  getDificultadModalidad: () => r(supabase.from('v_resumen_dificultad_modalidad').select('*')),
  getFrecuencias: () => r(supabase.from('v_frecuencias').select('*').order('clase')),
  getCorrelaciones: () => r(supabase.from('v_correlaciones').select('*')),
  histograma: (grupo = null, ancho = 10, fuente = 'final') =>
    r(supabase.rpc('fn_histograma', { p_grupo: grupo, p_ancho: Number(ancho), p_fuente: fuente })),
  boxplot: (grupo = null, fuente = 'final', dificultad = null) =>
    uno(supabase.rpc('fn_boxplot', { p_grupo: grupo, p_fuente: fuente, p_dificultad: dificultad })),
  regresion: (variable = 'promedio_practicas', grupo = null) => uno(supabase.rpc('fn_regresion', { p_variable: variable, p_grupo: grupo })),
  predecir: (x, variable = 'promedio_practicas', grupo = null) => r(supabase.rpc('fn_predecir', { p_x: x, p_variable: variable, p_grupo: grupo })),
  getPuntos: async (variable = 'promedio_practicas', grupo = null) => {
    if (!VARIABLES.includes(variable)) throw new Error(`Variable no válida: ${variable}`)
    let q = supabase.from('v_resumen_alumno').select(`x:${variable}, y:promedio_examenes, matricula`)
      .not('promedio_examenes', 'is', null).not('promedio_practicas', 'is', null)
    if (grupo) q = q.eq('id_grupo', grupo)
    return (await r(q)).map((p) => ({ x: Number(p.x), y: Number(p.y), matricula: p.matricula }))
  },

  // ---------------- Alumnos ----------------
  getAlumnos: () => r(supabase.from('v_resumen_alumno').select('*').order('matricula')),
  getAlumno: (matricula) => uno(supabase.from('v_resumen_alumno').select('*').eq('matricula', matricula)),
  fichaAlumno: (matricula) => r(supabase.rpc('fn_ficha_alumno', { p_matricula: matricula })),
  guardarAlumno: async (a, esNuevo) => {
    const datos = soloColumnas('alumno', a)
    if (!esNuevo) return r(supabase.from('alumno').update(datos).eq('matricula', a.matricula))
    // Matrícula nueva: la siguiente después de la más alta
    const ultima = await uno(supabase.from('alumno').select('matricula').order('matricula', { ascending: false }).limit(1))
    const sig = (Number(ultima?.matricula?.slice(4)) || 0) + 1
    return r(supabase.from('alumno').insert({ ...datos, matricula: `MAT-${String(sig).padStart(6, '0')}` }))
  },
  eliminarAlumno: (matricula) => r(supabase.from('alumno').delete().eq('matricula', matricula)),

  // ---------------- Notas de exámenes ----------------
  getNotasExamen: () => r(supabase.from('v_examen_detalle').select('*').order('matricula').order('fecha')),
  guardarNotaExamen: ({ matricula, nro_examen, nota }, esNuevo) =>
    esNuevo
      ? r(supabase.from('alumno_examen').insert({ matricula, nro_examen, nota: Number(nota) }))
      : r(supabase.from('alumno_examen').update({ nota: Number(nota) }).eq('matricula', matricula).eq('nro_examen', nro_examen)),
  eliminarNotaExamen: (matricula, nro_examen) =>
    r(supabase.from('alumno_examen').delete().eq('matricula', matricula).eq('nro_examen', nro_examen)),
  importarNotasExamen: async (filas) => {
    await r(supabase.from('alumno_examen').upsert(filas.map(({ matricula, nro_examen, nota }) => ({ matricula, nro_examen, nota })), { onConflict: 'matricula,nro_examen' }))
    return filas.length
  },

  // ---------------- Notas de prácticas ----------------
  getNotasPractica: () => r(supabase.from('v_practica_detalle').select('*').order('matricula').order('fecha')),
  guardarNotaPractica: ({ matricula, cod_practica, fecha, nota }, esNuevo) =>
    esNuevo
      ? r(supabase.from('alumno_practica').insert({ matricula, cod_practica, fecha, nota: Number(nota) }))
      : r(supabase.from('alumno_practica').update({ nota: Number(nota) }).eq('matricula', matricula).eq('cod_practica', cod_practica).eq('fecha', fecha)),
  eliminarNotaPractica: (matricula, cod_practica, fecha) =>
    r(supabase.from('alumno_practica').delete().eq('matricula', matricula).eq('cod_practica', cod_practica).eq('fecha', fecha)),
  importarNotasPractica: async (filas) => {
    await r(
      supabase.from('alumno_practica').upsert(
        filas.map(({ matricula, cod_practica, fecha, nota }) => ({ matricula, cod_practica, fecha, nota })),
        { onConflict: 'matricula,cod_practica,fecha' },
      ),
    )
    return filas.length
  },

  // ---------------- Catálogo ----------------
  guardarGrupo: (g, esNuevo) =>
    esNuevo
      ? r(supabase.from('grupo').insert(soloColumnas('grupo', { ...g, cupo: Number(g.cupo) })))
      : r(supabase.from('grupo').update({ paralelo: g.paralelo, cupo: Number(g.cupo) }).eq('id_grupo', g.id_grupo)),
  eliminarGrupo: (id) => r(supabase.from('grupo').delete().eq('id_grupo', id)),
  guardarExamen: (e, esNuevo) =>
    esNuevo
      ? r(supabase.from('examen').insert(soloColumnas('examen', { ...e, nro_preguntas: Number(e.nro_preguntas) })))
      : r(supabase.from('examen').update({ nro_preguntas: Number(e.nro_preguntas), fecha: e.fecha }).eq('nro_examen', e.nro_examen)),
  eliminarExamen: (nro) => r(supabase.from('examen').delete().eq('nro_examen', nro)),
  guardarPractica: async (p, esNuevo, profesores = []) => {
    const datos = soloColumnas('practica', p)
    if (esNuevo) await r(supabase.from('practica').insert(datos))
    else await r(supabase.from('practica').update(datos).eq('cod_practica', p.cod_practica))
    // Quién la diseñó: se quitan los que ya no están y se agregan los nuevos
    const actuales = (await r(supabase.from('profesor_practica').select('dni').eq('cod_practica', p.cod_practica))).map((x) => x.dni)
    const quitar = actuales.filter((d) => !profesores.includes(d))
    const agregar = profesores.filter((d) => !actuales.includes(d))
    if (quitar.length) await r(supabase.from('profesor_practica').delete().eq('cod_practica', p.cod_practica).in('dni', quitar))
    if (agregar.length)
      await r(supabase.from('profesor_practica').insert(agregar.map((dni) => ({ dni, cod_practica: p.cod_practica, fecha_diseno: new Date().toLocaleDateString('sv') }))))
  },
  eliminarPractica: (cod) => r(supabase.from('practica').delete().eq('cod_practica', cod)),
  guardarProfesor: (p, esNuevo) =>
    esNuevo
      ? r(supabase.from('profesor').insert(soloColumnas('profesor', p)))
      : r(supabase.from('profesor').update({ nombre: p.nombre, telefono: p.telefono }).eq('dni', p.dni)),
  eliminarProfesor: (dni) => r(supabase.from('profesor').delete().eq('dni', dni)),

  // ---------------- Auditoría ----------------
  // Cuántos registros tiene cada tabla (para el diagrama del modelo de datos).
  // head: true pide solo el conteo, sin traer las filas.
  getConteos: async () => {
    const tablas = ['grupo', 'alumno', 'examen', 'alumno_examen', 'practica', 'alumno_practica', 'profesor', 'profesor_practica', 'auditoria_notas']
    const conteos = await Promise.all(
      tablas.map(async (t) => {
        const { count, error } = await supabase.from(t).select('*', { count: 'exact', head: true })
        return [t, error ? null : count] // auditoria_notas: null para visitantes sin sesión (RLS)
      }),
    )
    return Object.fromEntries(conteos)
  },
  getAuditoria: (limite = 20) => r(supabase.from('auditoria_notas').select('*').order('fecha', { ascending: false }).limit(limite)),
  getAuditoriaAlumno: (matricula) =>
    r(supabase.from('auditoria_notas').select('*').eq('matricula', matricula).order('fecha', { ascending: false }).limit(30)),

  // ---------------- Tiempo real ----------------
  suscribir: (fn) => {
    oyentes.add(fn)
    if (!canal) {
      canal = supabase
        .channel('cambios-examenes')
        // Un solo filtro para todo el esquema (si una tabla no estuviera publicada,
        // un filtro por tabla haría que Supabase no entregue NINGÚN evento del canal)
        .on('postgres_changes', { event: '*', schema: 'public' }, () => oyentes.forEach((f) => f()))
        .subscribe()
    }
    return () => oyentes.delete(fn)
  },
}
