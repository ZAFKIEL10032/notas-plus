import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { ShieldCheck, ShieldAlert, MousePointerClick } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { useTema } from '@/context/TemaContext'
import { useFicha } from '@/context/FichaContext'
import { Card, PageHeader, Select, Skeleton, ErrorCaja, Concepto, EstadoBadge, Badge } from '@/components/ui'
import Chart from '@/components/Chart'
import SqlButton from '@/components/SqlButton'
import * as E from '@/lib/estadistica'
import { fmt } from '@/lib/formato'

const VARIABLES = {
  promedio_practicas: { nombre: 'Promedio de prácticas', unidad: '', min: 0, max: 100, paso: 1, inicial: 70, frase: 'punto más en el promedio de prácticas' },
  practicas_realizadas: { nombre: 'Prácticas realizadas', unidad: '', min: 0, max: 8, paso: 1, inicial: 6, frase: 'práctica más realizada' },
  intentos_extra: { nombre: 'Intentos extra (prácticas repetidas)', unidad: '', min: 0, max: 6, paso: 1, inicial: 1, frase: 'práctica repetida' },
}

// Valor t de Student para un intervalo del 95 % (con n grande se acerca a 1,96)
const T95 = (gl) => (gl > 120 ? 1.96 : gl > 60 ? 1.98 : gl > 30 ? 2.0 : gl > 20 ? 2.06 : 2.2)

// Interpretación de la fuerza de r (escala usual en estadística)
const fuerza = (r) => {
  const a = Math.abs(r)
  if (a >= 0.8) return 'muy fuerte'
  if (a >= 0.6) return 'fuerte'
  if (a >= 0.4) return 'moderada'
  if (a >= 0.2) return 'débil'
  return 'muy débil'
}

export default function Prediccion() {
  const { c } = useTema()
  const { abrirFicha } = useFicha()
  const cat = useDatos(() => api.getCatalogos())
  const [variable, setVariable] = useState('promedio_practicas')
  const [grupo, setGrupo] = useState('')
  const mId = grupo || null
  const cfg = VARIABLES[variable]
  const [x, setX] = useState(cfg.inicial)
  useEffect(() => setX(VARIABLES[variable].inicial), [variable])

  const reg = useDatos(() => api.regresion(variable, mId), [variable, mId])
  const pts = useDatos(() => api.getPuntos(variable, mId), [variable, mId])

  const r = reg.datos
  const a = r ? Number(r.intercepto) : 0
  const b = r ? Number(r.pendiente) : 0
  const yPred = E.redondear(Math.max(0, Math.min(100, a + b * x)))

  // Datos para la banda de confianza: n, x̄ y Sxx = Σ(x − x̄)²
  const resumenX = useMemo(() => {
    if (!pts.datos?.length) return null
    const xs = pts.datos.map((p) => p.x)
    const mx = E.media(xs)
    return { n: xs.length, mx, sxx: xs.reduce((s, v) => s + (v - mx) ** 2, 0), x0: Math.min(...xs), x1: Math.max(...xs) }
  }, [pts.datos])

  // Semiamplitud del IC 95 % de la media de y para un x dado
  const margen = (xv) => {
    if (!r || !resumenX) return 0
    const se = Number(r.error_estandar)
    return T95(resumenX.n - 2) * se * Math.sqrt(1 / resumenX.n + (xv - resumenX.mx) ** 2 / resumenX.sxx)
  }

  // Doble verificación: la misma regresión calculada en JavaScript
  const verif = useMemo(() => {
    if (!pts.datos?.length || !r) return null
    const js = E.regresion(pts.datos.map((p) => p.x), pts.datos.map((p) => p.y))
    const coincide = Math.abs(js.pendiente - b) < 1e-3 && Math.abs(js.intercepto - a) < 1e-2 && Math.abs(js.r2 - Number(r.r2)) < 1e-3
    return { js, coincide }
  }, [pts.datos, r, a, b])

  const opcion = useMemo(() => {
    if (!pts.datos || !r || !resumenX) return null
    const { x0, x1 } = resumenX
    const pasos = 40
    const grid = Array.from({ length: pasos + 1 }, (_, i) => x0 + ((x1 - x0) * i) / pasos)
    const inferior = grid.map((xv) => [xv, a + b * xv - margen(xv)])
    const ancho = grid.map((xv) => [xv, 2 * margen(xv)])
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p) =>
          p.seriesName === 'Alumnos'
            ? `<b>${p.data.matricula}</b><br/>${cfg.nombre}: ${fmt(p.value[0])}${cfg.unidad}<br/>Promedio de exámenes: <b>${fmt(p.value[1])}</b><br/><span style="opacity:.7">Clic para ver la ficha</span>`
            : p.seriesName,
      },
      legend: { top: 0, right: 0, data: ['Alumnos', 'Recta de regresión', 'IC 95 % de la media', 'Predicción'] },
      grid: { top: 40 },
      xAxis: { type: 'value', name: cfg.nombre, nameLocation: 'middle', nameGap: 28, min: Math.floor(x0) - (x1 - x0 < 15 ? 0.5 : 0), max: Math.ceil(x1) + (x1 - x0 < 15 ? 0.5 : 0), axisLabel: { formatter: (v) => (x1 - x0 < 15 && !Number.isInteger(v) ? '' : fmt(v)) }, splitLine: { lineStyle: { color: c.grid } } },
      yAxis: { type: 'value', name: 'Prom. exámenes', min: 0, max: 100 },
      series: [
        // Banda de confianza: una línea invisible abajo + el ancho apilado encima, relleno
        { name: 'base-banda', type: 'line', data: inferior, stack: 'banda', symbol: 'none', lineStyle: { opacity: 0 }, silent: true, tooltip: { show: false } },
        { name: 'IC 95 % de la media', type: 'line', data: ancho, stack: 'banda', symbol: 'none', lineStyle: { opacity: 0 }, areaStyle: { color: c.acento + '40' }, itemStyle: { color: c.acento + '80' }, silent: true, tooltip: { show: false } },
        {
          name: 'Alumnos', type: 'scatter', symbolSize: 7,
          data: pts.datos.map((p) => ({ value: [p.x, p.y], matricula: p.matricula })),
          itemStyle: { color: c.acento2, opacity: 0.5 },
          emphasis: { scale: 2, itemStyle: { opacity: 1 } },
        },
        {
          name: 'Recta de regresión',
          type: 'line', showSymbol: false, data: [[x0, a + b * x0], [x1, a + b * x1]],
          lineStyle: { color: c.acento, width: 3, shadowColor: c.acento, shadowBlur: 12 },
          itemStyle: { color: c.acento },
          tooltip: { show: false },
          markLine: { silent: true, symbol: 'none', lineStyle: { color: c.aviso, type: 'dashed' }, label: { show: false }, data: [{ yAxis: 51 }] },
        },
        {
          name: 'Predicción', type: 'effectScatter', symbolSize: 16, data: [[x, yPred]], itemStyle: { color: c.aviso },
          rippleEffect: { scale: 3, brushType: 'stroke' }, z: 10,
        },
      ],
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts.datos, r, resumenX, a, b, x, yPred, cfg, c])

  const mg = margen(x)

  return (
    <>
      <PageHeader titulo="Predicción con regresión lineal" descripcion="¿Practicar ayuda a rendir mejor en los exámenes? PostgreSQL calcula la recta de mínimos cuadrados entre una variable de las prácticas (x) y el promedio de exámenes (y).">
        <Select className="w-56" aria-label="Variable independiente (x)" value={variable} onChange={(e) => setVariable(e.target.value)}>
          {Object.entries(VARIABLES).map(([k, v]) => <option key={k} value={k}>x = {v.nombre}</option>)}
        </Select>
        <Select className="w-48" aria-label="Grupo" value={grupo} onChange={(e) => setGrupo(e.target.value)}>
          <option value="">Todos los grupos</option>
          {cat.datos?.grupos.map((g) => <option key={g.id_grupo} value={g.id_grupo}>Paralelo {g.paralelo}</option>)}
        </Select>
      </PageHeader>

      {reg.error && <ErrorCaja mensaje={reg.error} />}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          titulo="Diagrama de dispersión y recta de regresión"
          subtitulo={<>Cada punto es un alumno · {fmt(r?.n)} alumnos · <span className="inline-flex items-center gap-1"><MousePointerClick size={12} aria-hidden /> clic en un punto para ver su ficha</span></>}
          accion={<SqlButton clave="regresion" />}
        >
          {opcion ? (
            <Chart
              opcion={opcion}
              alto={400}
              etiqueta={`Dispersión de ${cfg.nombre} contra el promedio de exámenes, con la recta de regresión y su banda de confianza`}
              onClick={(p) => p.data?.matricula && abrirFicha(p.data.matricula)}
            />
          ) : <Skeleton className="h-96" />}
        </Card>

        <div className="flex flex-col gap-4">
          {/* Simulador */}
          <Card titulo="Simulador" subtitulo="Mueve el control y mira la predicción" accion={<SqlButton clave="predecir" />}>
            <label htmlFor="simulador-x" className="text-xs text-tenue">{cfg.nombre}</label>
            <p className="num text-2xl font-semibold">{fmt(x)}{cfg.unidad}</p>
            <input
              id="simulador-x"
              type="range"
              className="mt-2 w-full"
              min={cfg.min}
              max={cfg.max}
              step={cfg.paso}
              value={x}
              aria-valuetext={`${fmt(x)}${cfg.unidad}, nota estimada ${fmt(yPred)}`}
              onChange={(e) => setX(Number(e.target.value))}
            />
            <div className="mt-4 flex items-end justify-between rounded-xl border border-aviso/25 bg-aviso/5 p-4">
              <div>
                <p className="text-xs text-tenue">Promedio de exámenes estimado ŷ</p>
                <motion.p key={yPred} initial={{ scale: 0.9, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }} className="num text-4xl font-semibold text-aviso" aria-live="polite">
                  {r ? fmt(yPred, 2) : '—'}
                </motion.p>
                {r && (
                  <p className="mt-1 text-[11px] text-tenue">
                    IC 95 % de la media: {fmt(Math.max(0, yPred - mg), 1)} – {fmt(Math.min(100, yPred + mg), 1)}
                  </p>
                )}
              </div>
              {r && <EstadoBadge estado={yPred >= 51 ? 'Aprobado' : 'Reprobado'} />}
            </div>
          </Card>

          {/* Resultados del modelo */}
          <Card titulo="Resultados del modelo">
            {!r ? <Skeleton className="h-40" /> : (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ['Pendiente b', fmt(r.pendiente, 4)],
                  ['Intercepto a', fmt(r.intercepto, 4)],
                  ['Correlación r', fmt(r.r, 4)],
                  ['Determinación R²', `${fmt(r.r2 * 100, 1)} %`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-borde bg-panel-2 p-3">
                    <dt className="text-[11px] text-tenue">{k}</dt>
                    <dd className="num mt-0.5 text-lg font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
        </div>
      </div>

      {r && (
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2" titulo="Interpretación">
            <p className="text-sm leading-relaxed text-texto/90">
              La ecuación es <b className="text-acento-suave">ŷ = {fmt(a, 2)} {b < 0 ? '−' : '+'} {fmt(Math.abs(b), 3)}·x</b>. Por cada {cfg.frase}, el promedio de exámenes {b >= 0 ? 'sube' : 'baja'} en{' '}
              <b>{fmt(Math.abs(b), 2)} puntos</b>
              {variable === 'promedio_practicas' && <> (o {fmt(Math.abs(b) * 10, 1)} puntos por cada 10 puntos más en prácticas)</>}. La correlación es{' '}
              <b>{fuerza(r.r)} y {r.r >= 0 ? 'positiva' : 'negativa'}</b> (r = {fmt(r.r, 2)}), y la variable explica el{' '}
              <b>{fmt(r.r2 * 100, 1)} %</b> de la variación del promedio de exámenes; el resto depende de otros factores.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-texto/90">
              La <b>banda sombreada</b> es el intervalo de confianza del 95 % para el promedio de exámenes <i>esperado</i> según {cfg.nombre.toLowerCase()}: es más angosta cerca de la media ({fmt(resumenX?.mx, 1)}{cfg.unidad}) porque ahí hay más datos, y se ensancha en los extremos.
            </p>
            <div className="mt-4">
              <Concepto titulo="Regresión lineal simple">
                modelo que describe la relación entre una variable independiente (x) y una dependiente (y) con la recta que mejor se ajusta a los datos (mínimos cuadrados), y que sirve para predecir y a partir de x. R² indica qué porcentaje de la variación de y explica esa recta.
              </Concepto>
            </div>
            <div className="mt-3">
              <Concepto titulo="Intervalo de confianza">
                rango de valores que, con un nivel de confianza dado (aquí 95 %), contiene al valor verdadero que se quiere estimar; mientras más datos y menos dispersión, más angosto es.
              </Concepto>
            </div>
          </Card>

          <Card titulo="Doble verificación" subtitulo="La misma regresión calculada en JavaScript">
            {!verif ? <Skeleton className="h-32" /> : (
              <>
                <div className="mb-3 flex items-center gap-2">
                  {verif.coincide ? <ShieldCheck className="text-ok" size={20} aria-hidden /> : <ShieldAlert className="text-mal" size={20} aria-hidden />}
                  <Badge tono={verif.coincide ? 'ok' : 'mal'}>{verif.coincide ? 'SQL y JS coinciden' : 'Hay diferencias'}</Badge>
                </div>
                <table className="w-full text-xs">
                  <caption className="sr-only">Comparación de la regresión calculada en PostgreSQL y en JavaScript</caption>
                  <thead className="text-tenue"><tr><th scope="col" className="text-left font-medium"><span className="sr-only">Coeficiente</span></th><th scope="col" className="text-right font-medium">PostgreSQL</th><th scope="col" className="text-right font-medium">JavaScript</th></tr></thead>
                  <tbody className="num">
                    {[['b', r.pendiente, verif.js.pendiente], ['a', r.intercepto, verif.js.intercepto], ['r', r.r, verif.js.r], ['R²', r.r2, verif.js.r2]].map(([k, s, j]) => (
                      <tr key={k} className="border-t border-borde"><th scope="row" className="py-1.5 text-left font-normal">{k}</th><td className="py-1.5 text-right">{fmt(s, 4)}</td><td className="py-1.5 text-right">{fmt(j, 4)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
