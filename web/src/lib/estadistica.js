// =====================================================================
//  estadistica.js · Cálculos estadísticos en JavaScript
//  Se usan en el MODO DEMO y para VERIFICAR lo que devuelve PostgreSQL.
//  Cada función replica a su equivalente SQL (indicado en el comentario).
// =====================================================================

export const redondear = (x, d = 2) =>
  x === null || x === undefined || Number.isNaN(x) ? null : Math.round(x * 10 ** d) / 10 ** d

// AVG
export const media = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

// VAR_SAMP: varianza muestral (divide entre n - 1)
export const varianza = (xs) => {
  if (xs.length < 2) return null
  const m = media(xs)
  return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)
}

// STDDEV_SAMP
export const desviacion = (xs) => (xs.length < 2 ? null : Math.sqrt(varianza(xs)))

// PERCENTILE_CONT(p): percentil con interpolación lineal entre datos ordenados
export const percentil = (xs, p) => {
  if (!xs.length) return null
  const o = [...xs].sort((a, b) => a - b)
  const pos = (o.length - 1) * p
  const i = Math.floor(pos)
  const f = pos - i
  return i + 1 < o.length ? o[i] + f * (o[i + 1] - o[i]) : o[i]
}

export const mediana = (xs) => percentil(xs, 0.5)

// MODE(): valor más frecuente (en caso de empate, el menor, igual que PostgreSQL)
export const moda = (xs) => {
  const cuenta = new Map()
  xs.forEach((x) => cuenta.set(x, (cuenta.get(x) || 0) + 1))
  let mejor = null
  let max = 0
  ;[...cuenta.entries()].sort((a, b) => a[0] - b[0]).forEach(([v, c]) => {
    if (c > max) { max = c; mejor = v }
  })
  return mejor
}

// Resumen descriptivo completo (equivale a una fila de v_resumen_materia)
export const descriptiva = (xs) => {
  const m = media(xs)
  const s = desviacion(xs)
  const aprob = xs.filter((x) => x >= 51).length
  return {
    n: xs.length,
    media: redondear(m),
    mediana: redondear(mediana(xs)),
    moda: moda(xs.map((x) => Math.round(x))),
    desviacion: redondear(s),
    varianza: redondear(varianza(xs)),
    coef_variacion_pct: m ? redondear((100 * s) / m, 1) : null,
    minimo: xs.length ? Math.min(...xs) : null,
    q1: redondear(percentil(xs, 0.25)),
    q3: redondear(percentil(xs, 0.75)),
    maximo: xs.length ? Math.max(...xs) : null,
    rango: xs.length ? redondear(Math.max(...xs) - Math.min(...xs)) : null,
    pct_aprobados: xs.length ? redondear((100 * aprob) / xs.length, 1) : null,
  }
}

// CORR: coeficiente de correlación de Pearson
export const correlacion = (xs, ys) => {
  const mx = media(xs)
  const my = media(ys)
  let sxy = 0, sxx = 0, syy = 0
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i] - my)
    sxx += (x - mx) ** 2
    syy += (ys[i] - my) ** 2
  })
  return sxy / Math.sqrt(sxx * syy)
}

// REGR_SLOPE, REGR_INTERCEPT, REGR_R2 + error estándar de la estimación
export const regresion = (xs, ys) => {
  const n = xs.length
  const mx = media(xs)
  const my = media(ys)
  let sxy = 0, sxx = 0, syy = 0
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i] - my)
    sxx += (x - mx) ** 2
    syy += (ys[i] - my) ** 2
  })
  const b = sxy / sxx
  const a = my - b * mx
  const r = sxy / Math.sqrt(sxx * syy)
  const sce = syy - (sxy * sxy) / sxx            // suma de cuadrados del error
  return {
    n,
    pendiente: redondear(b, 4),
    intercepto: redondear(a, 4),
    r: redondear(r, 4),
    r2: redondear(r * r, 4),
    error_estandar: redondear(Math.sqrt(sce / (n - 2)), 4),
    media_x: redondear(mx),
    media_y: redondear(my),
  }
}

// Diagrama de caja con límites de Tukey (equivale a fn_boxplot)
export const boxplot = (xs) => {
  const q1 = percentil(xs, 0.25)
  const q3 = percentil(xs, 0.75)
  const ric = q3 - q1
  const li = q1 - 1.5 * ric
  const ls = q3 + 1.5 * ric
  const dentro = xs.filter((x) => x >= li && x <= ls)
  return {
    n: xs.length,
    minimo: Math.min(...xs),
    q1: redondear(q1),
    mediana: redondear(mediana(xs)),
    q3: redondear(q3),
    maximo: Math.max(...xs),
    ric: redondear(ric),
    limite_inf: redondear(li),
    limite_sup: redondear(ls),
    bigote_inf: Math.min(...dentro),
    bigote_sup: Math.max(...dentro),
    atipicos: xs.filter((x) => x < li || x > ls).sort((a, b) => a - b),
  }
}

// Histograma de 0 a 100 con ancho configurable (equivale a fn_histograma)
export const histograma = (xs, ancho = 10) => {
  const clases = []
  for (let li = 0; li < 100; li += ancho) {
    const ls = Math.min(li + ancho, 100)
    const fi = xs.filter((x) => x >= li && (x < ls || (ls === 100 && x <= 100))).length
    clases.push({
      intervalo: `[${li}, ${ls}${ls === 100 ? ']' : ')'}`,
      li,
      ls,
      fi,
      hi: xs.length ? redondear(fi / xs.length, 4) : 0,
    })
  }
  return clases
}

// Tabla de frecuencias con acumuladas (equivale a v_frecuencias)
export const tablaFrecuencias = (xs) => {
  let Fi = 0
  return histograma(xs, 10).map((c, i) => {
    Fi += c.fi
    return {
      clase: i + 1,
      intervalo: c.intervalo,
      marca_clase: (c.li + c.ls) / 2,
      fi: c.fi,
      hi: c.hi,
      Fi,
      Hi: redondear(Fi / xs.length, 4),
    }
  })
}

// Nota final del alumno (igual que v_resumen_alumno): 60 % exámenes + 40 % prácticas;
// si solo tiene uno de los dos, cuenta ese.
export const calcularNotaFinal = (promExamenes, promPracticas) =>
  promExamenes != null && promPracticas != null
    ? redondear(0.6 * promExamenes + 0.4 * promPracticas)
    : redondear(promExamenes ?? promPracticas)

export const NOTA_APROBACION = 51
