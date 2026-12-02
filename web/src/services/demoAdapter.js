// =====================================================================
//  demoAdapter.js · Base de datos simulada EN MEMORIA (modo demo)
//  Mismos datos que 05_seed.sql y mismas respuestas que las vistas,
//  funciones y triggers de PostgreSQL, pero calculadas en JavaScript.
//  Los cambios se pierden al recargar la página.
// =====================================================================
import datos from '@/data/demo.json'
import * as E from '@/lib/estadistica'

const APROBACION = E.NOTA_APROBACION
const hoy = () => new Date().toISOString().slice(0, 10)

// ------------------------- Tablas (copias editables) -------------------------
const db = {
  grupo: datos.grupos.map((g) => ({ ...g })),
  alumno: datos.alumnos.map((a) => ({ ...a })),
  examen: datos.examenes.map((e) => ({ ...e })),
  practica: datos.practicas.map((p) => ({ ...p })),
  profesor: datos.profesores.map((p) => ({ ...p })),
  profesor_practica: datos.profesor_practica.map((p) => ({ ...p })),
  alumno_examen: datos.alumno_examen.map(([matricula, nro_examen, nota]) => ({ matricula, nro_examen, nota, actualizado_en: '2026-12-01T12:00:00' })),
  alumno_practica: datos.alumno_practica.map(([matricula, cod_practica, fecha, nota]) => ({ matricula, cod_practica, fecha, nota, actualizado_en: '2026-12-01T12:00:00' })),
  auditoria: [],
}

// ------------------------- Utilidades -------------------------
const espera = (v) => new Promise((ok) => setTimeout(() => ok(structuredClone(v)), 100))
const falla = (msg) => Promise.reject(new Error(msg))
const oyentes = new Set()
const avisar = () => oyentes.forEach((f) => f())
const r2 = (x) => E.redondear(x)
const media = (xs) => (xs.length ? E.media(xs) : null)
const pctAprob = (xs) => (xs.length ? E.redondear((100 * xs.filter((x) => x >= APROBACION).length) / xs.length, 1) : null)
const estadoDe = (n) => (n == null ? 'Sin notas' : n >= APROBACION ? 'Aprobado' : 'Reprobado')
const alumnoDe = (m) => db.alumno.find((a) => a.matricula === m)
const grupoDe = (id) => db.grupo.find((g) => g.id_grupo === id)

// Trigger de auditoría (mismo formato que la tabla auditoria_notas)
const auditar = (tabla, operacion, antes, despues) => {
  const fila = despues || antes
  db.auditoria.unshift({
    id: db.auditoria.length + 1,
    tabla,
    matricula: fila.matricula,
    evaluacion: tabla === 'alumno_examen' ? fila.nro_examen : fila.cod_practica,
    operacion,
    nota_anterior: antes?.nota ?? null,
    nota_nueva: despues?.nota ?? null,
    valores_anteriores: antes ? { ...antes } : null,
    valores_nuevos: despues ? { ...despues } : null,
    usuario: 'demo',
    fecha: new Date().toISOString(),
  })
}

// ------------------------- "Vistas" -------------------------
// v_mejor_practica: mejor intento por alumno y práctica
const mejorPractica = () => {
  const mapa = new Map()
  db.alumno_practica.forEach((p) => {
    const k = `${p.matricula}|${p.cod_practica}`
    const v = mapa.get(k)
    if (!v) mapa.set(k, { matricula: p.matricula, cod_practica: p.cod_practica, nota: p.nota, intentos: 1 })
    else { v.nota = Math.max(v.nota, p.nota); v.intentos++ }
  })
  return [...mapa.values()]
}

// v_resumen_alumno: promedios, nota final (60/40) y estado
const resumenAlumnos = () => {
  const mejores = mejorPractica()
  return db.alumno.map((a) => {
    const ex = db.alumno_examen.filter((x) => x.matricula === a.matricula).map((x) => x.nota)
    const pr = mejores.filter((x) => x.matricula === a.matricula)
    const pe = media(ex)
    const pp = media(pr.map((x) => x.nota))
    const final = pe != null && pp != null ? 0.6 * pe + 0.4 * pp : pe ?? pp
    return {
      ...a,
      paralelo: grupoDe(a.id_grupo)?.paralelo,
      n_examenes: ex.length,
      promedio_examenes: r2(pe),
      practicas_realizadas: pr.length,
      intentos_extra: pr.reduce((s, x) => s + x.intentos - 1, 0),
      promedio_practicas: r2(pp),
      nota_final: r2(final),
      estado: estadoDe(final == null ? null : E.redondear(final)),
    }
  })
}

// fn_notas: las notas a analizar según grupo, fuente y dificultad
const notas = (grupo = null, fuente = 'final', dificultad = null) => {
  const deGrupo = (m) => !grupo || alumnoDe(m)?.id_grupo === grupo
  if (fuente === 'final') return resumenAlumnos().filter((r) => r.nota_final != null && deGrupo(r.matricula)).map((r) => ({ matricula: r.matricula, y: r.nota_final }))
  if (fuente === 'examenes') return db.alumno_examen.filter((x) => deGrupo(x.matricula)).map((x) => ({ matricula: x.matricula, y: x.nota }))
  if (fuente === 'practicas')
    return mejorPractica()
      .filter((x) => deGrupo(x.matricula) && (!dificultad || db.practica.find((p) => p.cod_practica === x.cod_practica)?.grado_dificultad === dificultad))
      .map((x) => ({ matricula: x.matricula, y: x.nota }))
  throw new Error(`Fuente no válida: ${fuente}`)
}

const examenDetalle = () =>
  db.alumno_examen.map((x) => {
    const a = alumnoDe(x.matricula)
    const e = db.examen.find((y) => y.nro_examen === x.nro_examen)
    return {
      matricula: x.matricula, alumno: a?.nombre, id_grupo: a?.id_grupo, paralelo: grupoDe(a?.id_grupo)?.paralelo,
      nro_examen: x.nro_examen, fecha: e?.fecha, nro_preguntas: e?.nro_preguntas,
      nota: x.nota, estado: estadoDe(x.nota), actualizado_en: x.actualizado_en,
    }
  })

const practicaDetalle = () => {
  const porPar = {}
  db.alumno_practica.forEach((x) => (porPar[`${x.matricula}|${x.cod_practica}`] ??= []).push(x))
  return db.alumno_practica.map((x) => {
    const a = alumnoDe(x.matricula)
    const p = db.practica.find((y) => y.cod_practica === x.cod_practica)
    const intentos = porPar[`${x.matricula}|${x.cod_practica}`].slice().sort((u, v) => u.fecha.localeCompare(v.fecha))
    return {
      matricula: x.matricula, alumno: a?.nombre, id_grupo: a?.id_grupo, paralelo: grupoDe(a?.id_grupo)?.paralelo,
      cod_practica: x.cod_practica, titulo: p?.titulo, grado_dificultad: p?.grado_dificultad, modalidad: p?.modalidad,
      fecha: x.fecha, nota: x.nota, estado: estadoDe(x.nota),
      nro_intento: intentos.indexOf(x) + 1,
      es_mejor_intento: x.nota === Math.max(...intentos.map((i) => i.nota)),
      actualizado_en: x.actualizado_en,
    }
  })
}

const resumenExamen = (grupo = null) =>
  db.examen
    .slice()
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((e) => {
      const xs = db.alumno_examen.filter((x) => x.nro_examen === e.nro_examen && (!grupo || alumnoDe(x.matricula)?.id_grupo === grupo)).map((x) => x.nota)
      const d = E.descriptiva(xs)
      return { ...e, n: xs.length, media: d.media, mediana: d.mediana, desviacion: d.desviacion, minimo: d.minimo, maximo: d.maximo, pct_aprobados: d.pct_aprobados }
    })

const resumenPractica = () => {
  const mejores = mejorPractica()
  return db.practica.map((p) => {
    const m = mejores.filter((x) => x.cod_practica === p.cod_practica)
    const xs = m.map((x) => x.nota)
    const d = E.descriptiva(xs)
    const profes = db.profesor_practica.filter((pp) => pp.cod_practica === p.cod_practica).map((pp) => db.profesor.find((x) => x.dni === pp.dni)?.nombre).sort()
    return {
      ...p, n: xs.length, media: d.media, desviacion: d.desviacion, pct_aprobados: d.pct_aprobados,
      repeticiones: m.reduce((s, x) => s + x.intentos - 1, 0),
      disenada_por: profes.length ? profes.join(', ') : null,
    }
  })
}

const grupos = () => {
  const res = resumenAlumnos()
  return db.grupo
    .slice()
    .sort((a, b) => a.paralelo.localeCompare(b.paralelo))
    .map((g) => {
      const rs = res.filter((r) => r.id_grupo === g.id_grupo)
      const finales = rs.map((r) => r.nota_final).filter((x) => x != null)
      return { ...g, cantidad_alumnos: rs.length, ocupacion_pct: E.redondear((100 * rs.length) / g.cupo, 1), promedio_final: r2(media(finales)), pct_aprobados: pctAprob(finales) }
    })
}

// ------------------------- Validaciones (equivalen a CHECK, UNIQUE, FK y triggers) -------------------------
const validarNota = (n) => {
  const v = Number(n)
  if (n === '' || n == null || Number.isNaN(v) || v < 0 || v > 100) throw new Error('La nota debe estar entre 0 y 100 (restricción CHECK).')
  return v
}
const validarCupo = (idGrupo, matriculaQueSeMueve = null) => {
  const g = grupoDe(idGrupo)
  if (!g) throw new Error('El grupo no existe (clave foránea).')
  const inscritos = db.alumno.filter((a) => a.id_grupo === idGrupo && a.matricula !== matriculaQueSeMueve).length
  if (inscritos >= g.cupo) throw new Error(`El grupo ${idGrupo} está lleno (cupo de ${g.cupo} alumnos)`)
}
const intentar = (fn) => {
  try {
    const r = fn()
    avisar()
    return espera(r ?? { ok: true })
  } catch (e) {
    return falla(e.message)
  }
}

// =====================================================================
export const demoAdapter = {
  // ---------------- Catálogos ----------------
  getCatalogos: () =>
    espera({
      grupos: grupos(),
      examenes: db.examen.slice().sort((a, b) => a.fecha.localeCompare(b.fecha)),
      practicas: db.practica.slice().sort((a, b) => a.cod_practica.localeCompare(b.cod_practica)),
      profesores: db.profesor,
    }),
  getGrupos: () => espera(grupos()),
  getProfesores: () =>
    espera(
      db.profesor.map((p) => {
        const cods = db.profesor_practica.filter((pp) => pp.dni === p.dni).map((pp) => pp.cod_practica)
        const xs = mejorPractica().filter((m) => cods.includes(m.cod_practica)).map((m) => m.nota)
        return { ...p, practicas_disenadas: cods.length, media_en_sus_practicas: r2(media(xs)) }
      }),
    ),
  getProfesorPractica: () => espera(db.profesor_practica),

  // ---------------- Estadística ----------------
  getKpisGenerales: () => {
    const res = resumenAlumnos()
    const fs = res.map((r) => r.nota_final).filter((x) => x != null)
    const d = E.descriptiva(fs)
    return espera({
      total_alumnos: db.alumno.length, alumnos_con_notas: fs.length, notas_examen: db.alumno_examen.length, notas_practica: db.alumno_practica.length,
      promedio_final: d.media, mediana: d.mediana, desviacion_estandar: d.desviacion, pct_aprobados: d.pct_aprobados, nota_minima: d.minimo, nota_maxima: d.maximo,
    })
  },
  getKpis: (grupo = null, fuente = 'final') => {
    const ys = notas(grupo, fuente).map((x) => x.y)
    const d = E.descriptiva(ys)
    return espera({
      total_alumnos: db.alumno.filter((a) => !grupo || a.id_grupo === grupo).length,
      total_registros: ys.length, promedio: d.media, mediana: d.mediana, desviacion: d.desviacion,
      pct_aprobados: d.pct_aprobados, minimo: d.minimo, maximo: d.maximo,
    })
  },
  getResumenExamen: (grupo = null) => espera(resumenExamen(grupo)),
  getResumenGrupo: (fuente = 'final') =>
    espera(
      db.grupo
        .slice()
        .sort((a, b) => a.paralelo.localeCompare(b.paralelo))
        .map((g) => {
          const ys = notas(g.id_grupo, fuente).map((x) => x.y)
          const d = E.descriptiva(ys)
          return { id_grupo: g.id_grupo, paralelo: g.paralelo, n: ys.length, media: d.media, desviacion: d.desviacion, pct_aprobados: d.pct_aprobados }
        }),
    ),
  getResumenPractica: () => espera(resumenPractica()),
  getDificultadModalidad: () => {
    const grupos2 = {}
    const mejores = mejorPractica()
    mejores.forEach((m) => {
      const p = db.practica.find((x) => x.cod_practica === m.cod_practica)
      ;(grupos2[`${p.grado_dificultad}|${p.modalidad}`] ??= []).push(m.nota)
    })
    return espera(
      Object.entries(grupos2).map(([k, xs]) => {
        const [grado_dificultad, modalidad] = k.split('|')
        const d = E.descriptiva(xs)
        return { grado_dificultad, modalidad, n: xs.length, media: d.media, desviacion: d.desviacion, pct_aprobados: d.pct_aprobados }
      }),
    )
  },
  getFrecuencias: () => espera(E.tablaFrecuencias(notas(null, 'final').map((x) => x.y))),
  getCorrelaciones: () => {
    const vars = ['promedio_examenes', 'promedio_practicas', 'nota_final', 'practicas_realizadas', 'intentos_extra']
    const rs = resumenAlumnos().filter((r) => r.promedio_examenes != null && r.promedio_practicas != null)
    const filas = []
    vars.forEach((vx) => vars.forEach((vy) => {
      const r = E.correlacion(rs.map((x) => x[vx]), rs.map((x) => x[vy]))
      filas.push({ variable_x: vx, variable_y: vy, r: Number.isFinite(r) ? E.redondear(r, 4) : null })
    }))
    return espera(filas)
  },
  histograma: (grupo = null, ancho = 10, fuente = 'final') => espera(E.histograma(notas(grupo, fuente).map((x) => x.y), Number(ancho))),
  boxplot: (grupo = null, fuente = 'final', dificultad = null) => espera(E.boxplot(notas(grupo, fuente, dificultad).map((x) => x.y))),

  regresion: (variable = 'promedio_practicas', grupo = null) => {
    if (!['promedio_practicas', 'practicas_realizadas', 'intentos_extra'].includes(variable)) return falla(`Variable no válida: ${variable}`)
    const rs = resumenAlumnos().filter((r) => r.promedio_examenes != null && r.promedio_practicas != null && (!grupo || r.id_grupo === grupo))
    return espera({ variable, ...E.regresion(rs.map((r) => r[variable]), rs.map((r) => r.promedio_examenes)) })
  },
  predecir: async (x, variable = 'promedio_practicas', grupo = null) => {
    const r = await demoAdapter.regresion(variable, grupo)
    return E.redondear(Math.max(0, Math.min(100, r.intercepto + r.pendiente * x)))
  },
  getPuntos: (variable = 'promedio_practicas', grupo = null) =>
    espera(
      resumenAlumnos()
        .filter((r) => r.promedio_examenes != null && r.promedio_practicas != null && (!grupo || r.id_grupo === grupo))
        .map((r) => ({ x: r[variable], y: r.promedio_examenes, matricula: r.matricula })),
    ),

  // ---------------- Alumnos ----------------
  getAlumnos: () => espera(resumenAlumnos()),
  getAlumno: (matricula) => espera(resumenAlumnos().find((r) => r.matricula === matricula) ?? null),
  fichaAlumno: (matricula) => {
    const rex = Object.fromEntries(resumenExamen().map((e) => [e.nro_examen, e.media]))
    const rpr = Object.fromEntries(resumenPractica().map((p) => [p.cod_practica, p.media]))
    const ex = db.alumno_examen.filter((x) => x.matricula === matricula).map((x) => {
      const e = db.examen.find((y) => y.nro_examen === x.nro_examen)
      return { tipo: 'Examen', codigo: x.nro_examen, descripcion: `Examen ${x.nro_examen} (${e.nro_preguntas} preguntas)`, fecha: e.fecha, nota: x.nota, promedio_curso: rex[x.nro_examen], diferencia: r2(x.nota - rex[x.nro_examen]), intentos: 1 }
    })
    const pr = mejorPractica().filter((m) => m.matricula === matricula).map((m) => {
      const p = db.practica.find((y) => y.cod_practica === m.cod_practica)
      const fecha = db.alumno_practica.filter((x) => x.matricula === matricula && x.cod_practica === m.cod_practica).map((x) => x.fecha).sort().at(-1)
      return { tipo: 'Práctica', codigo: m.cod_practica, descripcion: p.titulo, fecha, nota: m.nota, promedio_curso: rpr[m.cod_practica], diferencia: r2(m.nota - rpr[m.cod_practica]), intentos: m.intentos }
    })
    return espera([...ex, ...pr].sort((a, b) => a.fecha.localeCompare(b.fecha)))
  },
  guardarAlumno: (a, esNuevo) =>
    intentar(() => {
      if (!a.nombre?.trim()) throw new Error('El nombre es obligatorio.')
      if (!/^[0-9]{5,10}$/.test(String(a.ci ?? ''))) throw new Error('El CI debe tener solo números (5 a 10 dígitos).')
      if (db.alumno.some((x) => x.ci === a.ci && x.matricula !== a.matricula)) throw new Error('Ya existe un alumno con ese CI (restricción UNIQUE).')
      if (esNuevo) {
        validarCupo(a.id_grupo)
        const sig = Math.max(0, ...db.alumno.map((x) => Number(x.matricula.slice(4)))) + 1
        db.alumno.push({ matricula: `MAT-${String(sig).padStart(6, '0')}`, nombre: a.nombre.trim(), ci: a.ci, id_grupo: a.id_grupo })
      } else {
        const actual = alumnoDe(a.matricula)
        if (actual.id_grupo !== a.id_grupo) validarCupo(a.id_grupo, a.matricula)
        Object.assign(actual, { nombre: a.nombre.trim(), ci: a.ci, id_grupo: a.id_grupo })
      }
    }),
  eliminarAlumno: (matricula) =>
    intentar(() => {
      db.alumno_examen.filter((x) => x.matricula === matricula).forEach((x) => auditar('alumno_examen', 'DELETE', x, null))
      db.alumno_practica.filter((x) => x.matricula === matricula).forEach((x) => auditar('alumno_practica', 'DELETE', x, null))
      db.alumno_examen = db.alumno_examen.filter((x) => x.matricula !== matricula)          // ON DELETE CASCADE
      db.alumno_practica = db.alumno_practica.filter((x) => x.matricula !== matricula)
      db.alumno = db.alumno.filter((x) => x.matricula !== matricula)
    }),

  // ---------------- Notas de exámenes ----------------
  getNotasExamen: () => espera(examenDetalle()),
  guardarNotaExamen: ({ matricula, nro_examen, nota }, esNuevo) =>
    intentar(() => {
      const v = validarNota(nota)
      const actual = db.alumno_examen.find((x) => x.matricula === matricula && x.nro_examen === nro_examen)
      if (esNuevo) {
        if (!alumnoDe(matricula) || !db.examen.some((e) => e.nro_examen === nro_examen)) throw new Error('Alumno o examen inexistente (clave foránea).')
        if (actual) throw new Error('Ese alumno ya tiene nota en ese examen (clave primaria). Edítala desde la tabla.')
        const nueva = { matricula, nro_examen, nota: v, actualizado_en: new Date().toISOString() }
        db.alumno_examen.push(nueva)
        auditar('alumno_examen', 'INSERT', null, nueva)
      } else {
        if (!actual) throw new Error('La nota ya no existe.')
        if (actual.nota === v) return
        const antes = { ...actual }
        Object.assign(actual, { nota: v, actualizado_en: new Date().toISOString() })
        auditar('alumno_examen', 'UPDATE', antes, actual)
      }
    }),
  eliminarNotaExamen: (matricula, nro_examen) =>
    intentar(() => {
      const actual = db.alumno_examen.find((x) => x.matricula === matricula && x.nro_examen === nro_examen)
      db.alumno_examen = db.alumno_examen.filter((x) => x !== actual)
      if (actual) auditar('alumno_examen', 'DELETE', actual, null)
    }),
  importarNotasExamen: (filas) =>
    intentar(() => {
      filas.forEach((f) => {
        const actual = db.alumno_examen.find((x) => x.matricula === f.matricula && x.nro_examen === f.nro_examen)
        if (actual) { const antes = { ...actual }; actual.nota = f.nota; auditar('alumno_examen', 'UPDATE', antes, actual) }
        else { const n = { ...f, actualizado_en: new Date().toISOString() }; db.alumno_examen.push(n); auditar('alumno_examen', 'INSERT', null, n) }
      })
      return filas.length
    }),

  // ---------------- Notas de prácticas ----------------
  getNotasPractica: () => espera(practicaDetalle()),
  guardarNotaPractica: ({ matricula, cod_practica, fecha, nota }, esNuevo) =>
    intentar(() => {
      const v = validarNota(nota)
      if (!fecha) throw new Error('La fecha es obligatoria.')
      const actual = db.alumno_practica.find((x) => x.matricula === matricula && x.cod_practica === cod_practica && x.fecha === fecha)
      if (esNuevo) {
        if (!alumnoDe(matricula) || !db.practica.some((p) => p.cod_practica === cod_practica)) throw new Error('Alumno o práctica inexistente (clave foránea).')
        if (actual) throw new Error('Ese alumno ya tiene un intento de esa práctica en esa fecha (clave primaria).')
        const nueva = { matricula, cod_practica, fecha, nota: v, actualizado_en: new Date().toISOString() }
        db.alumno_practica.push(nueva)
        auditar('alumno_practica', 'INSERT', null, nueva)
      } else {
        if (!actual) throw new Error('La nota ya no existe.')
        if (actual.nota === v) return
        const antes = { ...actual }
        Object.assign(actual, { nota: v, actualizado_en: new Date().toISOString() })
        auditar('alumno_practica', 'UPDATE', antes, actual)
      }
    }),
  eliminarNotaPractica: (matricula, cod_practica, fecha) =>
    intentar(() => {
      const actual = db.alumno_practica.find((x) => x.matricula === matricula && x.cod_practica === cod_practica && x.fecha === fecha)
      db.alumno_practica = db.alumno_practica.filter((x) => x !== actual)
      if (actual) auditar('alumno_practica', 'DELETE', actual, null)
    }),
  importarNotasPractica: (filas) =>
    intentar(() => {
      filas.forEach((f) => {
        const actual = db.alumno_practica.find((x) => x.matricula === f.matricula && x.cod_practica === f.cod_practica && x.fecha === f.fecha)
        if (actual) { const antes = { ...actual }; actual.nota = f.nota; auditar('alumno_practica', 'UPDATE', antes, actual) }
        else { const n = { ...f, actualizado_en: new Date().toISOString() }; db.alumno_practica.push(n); auditar('alumno_practica', 'INSERT', null, n) }
      })
      return filas.length
    }),

  // ---------------- Catálogo ----------------
  guardarGrupo: (g, esNuevo) =>
    intentar(() => {
      if (!/^[A-Z]$/.test(g.paralelo ?? '')) throw new Error('El paralelo debe ser una sola letra mayúscula.')
      const cupo = Number(g.cupo)
      if (!(cupo > 0)) throw new Error('El cupo debe ser mayor que 0.')
      if (db.grupo.some((x) => x.paralelo === g.paralelo && x.id_grupo !== g.id_grupo)) throw new Error('Ya existe un grupo con ese paralelo (restricción UNIQUE).')
      if (esNuevo) {
        if (!g.id_grupo || db.grupo.some((x) => x.id_grupo === g.id_grupo)) throw new Error('Ya existe un grupo con ese código (clave primaria).')
        db.grupo.push({ id_grupo: g.id_grupo, paralelo: g.paralelo, cupo })
      } else {
        const inscritos = db.alumno.filter((a) => a.id_grupo === g.id_grupo).length
        if (cupo < inscritos) throw new Error(`El grupo ${g.id_grupo} ya tiene ${inscritos} alumnos: el cupo no puede ser menor`)
        Object.assign(grupoDe(g.id_grupo), { paralelo: g.paralelo, cupo })
      }
    }),
  eliminarGrupo: (id) =>
    intentar(() => {
      if (db.alumno.some((a) => a.id_grupo === id)) throw new Error('No se puede borrar: el grupo tiene alumnos (ON DELETE RESTRICT).')
      db.grupo = db.grupo.filter((g) => g.id_grupo !== id)
    }),
  guardarExamen: (e, esNuevo) =>
    intentar(() => {
      const n = Number(e.nro_preguntas)
      if (!(n > 0)) throw new Error('El número de preguntas debe ser mayor que 0 (restricción CHECK).')
      if (!e.fecha) throw new Error('La fecha es obligatoria.')
      if (esNuevo) {
        if (!e.nro_examen || db.examen.some((x) => x.nro_examen === e.nro_examen)) throw new Error('Ya existe un examen con ese número (clave primaria).')
        db.examen.push({ nro_examen: e.nro_examen, nro_preguntas: n, fecha: e.fecha })
      } else Object.assign(db.examen.find((x) => x.nro_examen === e.nro_examen), { nro_preguntas: n, fecha: e.fecha })
    }),
  eliminarExamen: (nro) =>
    intentar(() => {
      if (db.alumno_examen.some((x) => x.nro_examen === nro)) throw new Error('No se puede borrar: el examen ya tiene notas (ON DELETE RESTRICT).')
      db.examen = db.examen.filter((x) => x.nro_examen !== nro)
    }),
  guardarPractica: (p, esNuevo, profesores = []) =>
    intentar(() => {
      if (!p.titulo?.trim()) throw new Error('El título es obligatorio.')
      if (esNuevo) {
        if (!p.cod_practica || db.practica.some((x) => x.cod_practica === p.cod_practica)) throw new Error('Ya existe una práctica con ese código (clave primaria).')
        db.practica.push({ cod_practica: p.cod_practica, titulo: p.titulo.trim(), grado_dificultad: p.grado_dificultad, modalidad: p.modalidad })
      } else Object.assign(db.practica.find((x) => x.cod_practica === p.cod_practica), { titulo: p.titulo.trim(), grado_dificultad: p.grado_dificultad, modalidad: p.modalidad })
      // quién la diseñó (tabla profesor_practica)
      const antes = db.profesor_practica.filter((x) => x.cod_practica === p.cod_practica)
      db.profesor_practica = [
        ...db.profesor_practica.filter((x) => x.cod_practica !== p.cod_practica),
        ...profesores.map((dni) => antes.find((x) => x.dni === dni) ?? { dni, cod_practica: p.cod_practica, fecha_diseno: hoy() }),
      ]
    }),
  eliminarPractica: (cod) =>
    intentar(() => {
      if (db.alumno_practica.some((x) => x.cod_practica === cod)) throw new Error('No se puede borrar: la práctica ya tiene notas (ON DELETE RESTRICT).')
      db.profesor_practica = db.profesor_practica.filter((x) => x.cod_practica !== cod)
      db.practica = db.practica.filter((x) => x.cod_practica !== cod)
    }),
  guardarProfesor: (p, esNuevo) =>
    intentar(() => {
      if (!p.nombre?.trim()) throw new Error('El nombre es obligatorio.')
      if (!/^[0-9]{7,8}$/.test(String(p.telefono ?? ''))) throw new Error('El teléfono debe tener 7 u 8 dígitos.')
      if (esNuevo) {
        if (!p.dni || db.profesor.some((x) => x.dni === p.dni)) throw new Error('Ya existe un profesor con ese DNI (clave primaria).')
        db.profesor.push({ dni: p.dni, nombre: p.nombre.trim(), telefono: p.telefono })
      } else Object.assign(db.profesor.find((x) => x.dni === p.dni), { nombre: p.nombre.trim(), telefono: p.telefono })
    }),
  eliminarProfesor: (dni) =>
    intentar(() => {
      db.profesor_practica = db.profesor_practica.filter((x) => x.dni !== dni)   // ON DELETE CASCADE
      db.profesor = db.profesor.filter((x) => x.dni !== dni)
    }),

  // ---------------- Auditoría y tiempo real ----------------
  getConteos: () =>
    espera({
      grupo: db.grupo.length, alumno: db.alumno.length, examen: db.examen.length,
      alumno_examen: db.alumno_examen.length, practica: db.practica.length,
      alumno_practica: db.alumno_practica.length, profesor: db.profesor.length,
      profesor_practica: db.profesor_practica.length, auditoria_notas: db.auditoria.length,
    }),
  getAuditoria: (limite = 20) => espera(db.auditoria.slice(0, limite)),
  getAuditoriaAlumno: (matricula) => espera(db.auditoria.filter((a) => a.matricula === matricula).slice(0, 30)),
  suscribir: (fn) => {
    oyentes.add(fn)
    return () => oyentes.delete(fn)
  },
}
