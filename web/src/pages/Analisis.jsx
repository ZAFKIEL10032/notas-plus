import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MousePointerClick } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { useTema } from '@/context/TemaContext'
import { Card, PageHeader, Select, Skeleton, ErrorCaja, Concepto } from '@/components/ui'
import Chart from '@/components/Chart'
import SqlButton from '@/components/SqlButton'
import AlumnosEnRango from '@/components/AlumnosEnRango'
import { ChipsGrupo, SelectorFuente } from '@/components/Filtros'
import { fmt, fmtPct } from '@/lib/formato'
import { FUENTES, DIFICULTADES, MODALIDADES, nombreFuente } from '@/lib/fuentes'

const VARIABLES = {
  promedio_examenes: 'Prom. exámenes',
  promedio_practicas: 'Prom. prácticas',
  nota_final: 'Nota final',
  practicas_realizadas: 'Prácticas hechas',
  intentos_extra: 'Intentos extra',
}

const Pista = ({ children }) => (
  <span className="inline-flex items-center gap-1 text-[11px] text-tenue"><MousePointerClick size={12} aria-hidden /> {children}</span>
)

function Medida({ nombre, valor, simbolo }) {
  return (
    <div className="rounded-xl border border-borde bg-panel-2 p-3">
      <p className="text-[11px] uppercase tracking-wider text-tenue">{nombre} {simbolo && <span className="normal-case text-acento-suave">{simbolo}</span>}</p>
      <p className="num mt-1 text-xl font-semibold">{valor ?? '—'}</p>
    </div>
  )
}

// Series de ECharts para varios diagramas de caja + sus atípicos
const seriesCaja = (cajas, c, resaltar) => [
  {
    type: 'boxplot',
    boxWidth: ['30%', '50%'],
    itemStyle: { color: c.acento + '33', borderColor: c.acentoClaro, borderWidth: 1.5 },
    data: cajas.map((x) => ({
      value: [x.bigote_inf, x.q1, x.mediana, x.q3, x.bigote_sup].map(Number),
      clave: x.clave,
      itemStyle: resaltar && x.clave === resaltar ? { borderColor: c.aviso, borderWidth: 2.5 } : undefined,
    })),
  },
  {
    type: 'scatter',
    symbolSize: 7,
    itemStyle: { color: c.aviso },
    data: cajas.flatMap((x, i) => (x.atipicos || []).map((v) => [i, Number(v)])),
  },
]
const tooltipCaja = (pie) => ({
  trigger: 'item',
  formatter: (p) =>
    p.seriesType === 'boxplot'
      ? `<b>${p.name}</b><br/>Bigote sup.: ${fmt(p.value[5])}<br/>Q3: ${fmt(p.value[4])}<br/>Mediana: ${fmt(p.value[3])}<br/>Q1: ${fmt(p.value[2])}<br/>Bigote inf.: ${fmt(p.value[1])}${pie ? `<br/><span style="opacity:.7">${pie}</span>` : ''}`
      : `Atípico: <b>${fmt(p.value[1])}</b>`,
})

export default function Analisis() {
  const { c, tema } = useTema()
  const [params, setParams] = useSearchParams()
  const grupo = params.get('grupo')
  const fuente = FUENTES.some((f) => f.id === params.get('fuente')) ? params.get('fuente') : 'final'
  const filtrar = (cambios) => {
    const p = new URLSearchParams(params)
    Object.entries(cambios).forEach(([k, v]) => (v == null || (k === 'fuente' && v === 'final') ? p.delete(k) : p.set(k, v)))
    setParams(p, { replace: true })
  }
  const [ancho, setAncho] = useState(10)
  const [rango, setRango] = useState(null)

  const cat = useDatos(() => api.getCatalogos())
  const kpis = useDatos(() => api.getKpis(grupo, fuente), [grupo, fuente])
  const caja = useDatos(() => api.boxplot(grupo, fuente), [grupo, fuente])
  const hist = useDatos(() => api.histograma(grupo, ancho, fuente), [grupo, ancho, fuente])
  const frec = useDatos(() => api.getFrecuencias())
  const corr = useDatos(() => api.getCorrelaciones())
  const difMod = useDatos(() => api.getDificultadModalidad())
  // Un diagrama de caja por grupo para compararlos
  const cajasGrupo = useDatos(async () => {
    const { grupos } = await api.getCatalogos()
    return Promise.all(grupos.map(async (g) => ({ clave: g.id_grupo, nombre: `Paralelo ${g.paralelo}`, ...(await api.boxplot(g.id_grupo, fuente)) })))
  }, [fuente])
  // Y uno por dificultad de práctica (mejor intento)
  const cajasDificultad = useDatos(
    () => Promise.all(DIFICULTADES.map(async (d) => ({ clave: d.id, nombre: d.nombre, ...(await api.boxplot(grupo, 'practicas', d.id)) }))),
    [grupo],
  )

  const paralelo = cat.datos?.grupos.find((g) => g.id_grupo === grupo)?.paralelo
  const descripcion = `${nombreFuente(fuente)} · ${grupo ? `paralelo ${paralelo ?? grupo}` : 'todos los grupos'}`

  const medidas = caja.datos && kpis.datos ? { ...caja.datos, ...kpis.datos } : null

  const opHist = useMemo(() => {
    if (!hist.datos) return null
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (p) => `${p[0].name}<br/>fi = <b>${fmt(p[0].value)}</b> · hi = ${fmtPct(hist.datos[p[0].dataIndex].hi * 100)}<br/><span style="opacity:.7">Clic para ver quiénes</span>`,
      },
      xAxis: { type: 'category', data: hist.datos.map((h) => h.intervalo), axisLabel: { fontSize: 10, interval: 0, rotate: ancho < 10 ? 45 : 0 } },
      yAxis: { type: 'value', name: 'Frecuencia' },
      series: [{
        type: 'bar', barCategoryGap: '4%',
        data: hist.datos.map((h) => ({ value: Number(h.fi), rango: { li: Number(h.li), ls: Number(h.ls) }, itemStyle: { color: Number(h.ls) <= 50 ? c.mal + 'b3' : c.acento + 'cc', borderRadius: [5, 5, 0, 0] } })),
      }],
    }
  }, [hist.datos, ancho, c])

  const opCajasGrupo = useMemo(() => {
    if (!cajasGrupo.datos) return null
    const d = cajasGrupo.datos.filter((x) => Number(x.n) > 0)
    return {
      tooltip: tooltipCaja('Clic para filtrar por este grupo'),
      xAxis: { type: 'category', data: d.map((x) => x.nombre) },
      yAxis: { type: 'value', min: 0, max: 100, name: nombreFuente(fuente) },
      series: seriesCaja(d, c, grupo),
    }
  }, [cajasGrupo.datos, grupo, c, fuente])

  const opCajasDificultad = useMemo(() => {
    if (!cajasDificultad.datos) return null
    const d = cajasDificultad.datos.filter((x) => Number(x.n) > 0)
    return {
      tooltip: tooltipCaja(),
      xAxis: { type: 'category', data: d.map((x) => x.nombre) },
      yAxis: { type: 'value', min: 0, max: 100, name: 'Mejor intento' },
      series: seriesCaja(d, c),
    }
  }, [cajasDificultad.datos, c])

  // Barras agrupadas: dificultad × modalidad
  const opDifMod = useMemo(() => {
    if (!difMod.datos) return null
    const media = (dif, mod) => difMod.datos.find((x) => x.grado_dificultad === dif && x.modalidad === mod)
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (ps) =>
          `<b>${ps[0].name}</b><br/>` +
          ps.map((p) => { const f = media(DIFICULTADES[p.dataIndex].id, MODALIDADES[p.seriesIndex].id); return `${p.marker}${p.seriesName}: <b>${fmt(p.value, 2)}</b> (n = ${fmt(f?.n)})` }).join('<br/>'),
      },
      legend: { bottom: 0 },
      grid: { top: 28, bottom: 32 },
      xAxis: { type: 'category', data: DIFICULTADES.map((d) => d.nombre) },
      yAxis: { type: 'value', min: 0, max: 100, name: 'Media' },
      series: MODALIDADES.map((m, i) => ({
        name: m.nombre,
        type: 'bar',
        barGap: '15%',
        data: DIFICULTADES.map((d) => (media(d.id, m.id) ? Number(media(d.id, m.id).media) : null)),
        itemStyle: { borderRadius: [6, 6, 0, 0], color: i === 0 ? c.acento : c.acento2 },
        label: { show: true, position: 'top', color: c.tenue, fontSize: 10, formatter: (p) => fmt(p.value, 1) },
        markLine: i === 0 ? { symbol: 'none', label: { formatter: '51', color: c.aviso }, lineStyle: { color: c.aviso, type: 'dashed' }, data: [{ yAxis: 51 }] } : undefined,
      })),
    }
  }, [difMod.datos, c])

  const opCorr = useMemo(() => {
    if (!corr.datos) return null
    const vars = Object.keys(VARIABLES)
    return {
      tooltip: { formatter: (p) => `${VARIABLES[vars[p.value[0]]]} × ${VARIABLES[vars[p.value[1]]]}<br/>r = <b>${fmt(p.value[2], 2)}</b>` },
      grid: { left: 8, right: 8, top: 8, bottom: 56, containLabel: true },
      xAxis: { type: 'category', data: vars.map((v) => VARIABLES[v]), axisLabel: { rotate: 30, fontSize: 10 } },
      yAxis: { type: 'category', data: vars.map((v) => VARIABLES[v]), axisLabel: { fontSize: 10 } },
      visualMap: {
        min: -1, max: 1, calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 160,
        inRange: { color: c.divergente }, textStyle: { color: c.tenue }, formatter: (v) => fmt(v, 1),
      },
      series: [{
        type: 'heatmap',
        // texto oscuro o claro según la intensidad de la celda, para que siempre se lea
        data: corr.datos
          .filter((x) => vars.includes(x.variable_x) && vars.includes(x.variable_y))
          .map((x) => {
            const fuerte = Math.abs(Number(x.r)) > 0.55
            return {
              value: [vars.indexOf(x.variable_x), vars.indexOf(x.variable_y), Number(x.r)],
              label: { color: tema === 'oscuro' ? (fuerte ? '#15151f' : '#ffffff') : fuerte ? '#ffffff' : '#15151f' },
            }
          }),
        label: { show: true, fontSize: 10, formatter: (p) => fmt(p.value[2], 2) },
        itemStyle: { borderColor: c.fondo, borderWidth: 2, borderRadius: 4 },
      }],
    }
  }, [corr.datos, c, tema])

  return (
    <>
      <PageHeader titulo="Análisis estadístico" descripcion="Estadística descriptiva, distribución y relación entre variables. Elige qué notas analizar y de qué grupo." />

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-borde bg-panel/60 p-3 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1"><ChipsGrupo grupos={cat.datos?.grupos} valor={grupo} onCambiar={(g) => filtrar({ grupo: g })} /></div>
        <SelectorFuente valor={fuente} onCambiar={(f) => filtrar({ fuente: f })} />
      </div>

      {(caja.error || kpis.error) && <ErrorCaja mensaje={caja.error || kpis.error} />}

      {/* Medidas descriptivas */}
      <Card titulo="Medidas descriptivas" subtitulo={descripcion} accion={<SqlButton clave="kpis" />}>
        {!medidas ? <Skeleton className="h-24" /> : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            <Medida nombre="n" valor={fmt(medidas.n)} />
            <Medida nombre="Media" simbolo="x̄" valor={fmt(medidas.promedio, 2)} />
            <Medida nombre="Mediana" simbolo="Me" valor={fmt(medidas.mediana, 2)} />
            <Medida nombre="Desv. est." simbolo="s" valor={fmt(medidas.desviacion, 2)} />
            <Medida nombre="Q1" valor={fmt(medidas.q1, 2)} />
            <Medida nombre="Q3" valor={fmt(medidas.q3, 2)} />
            <Medida nombre="RIC" valor={fmt(medidas.ric, 2)} />
            <Medida nombre="Aprobados" valor={fmtPct(medidas.pct_aprobados)} />
          </div>
        )}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card
          titulo={`Histograma · ${nombreFuente(fuente)}`}
          subtitulo={<>Rojo = intervalos reprobatorios · <Pista>clic para ver quiénes</Pista></>}
          accion={
            <div className="flex items-center gap-2">
              <Select aria-label="Ancho de los intervalos" className="w-28 py-1 text-xs" value={ancho} onChange={(e) => setAncho(Number(e.target.value))}>
                <option value={5}>Ancho 5</option>
                <option value={10}>Ancho 10</option>
                <option value={20}>Ancho 20</option>
              </Select>
              <SqlButton clave="histograma" />
            </div>
          }
        >
          {opHist ? (
            <Chart opcion={opHist} alto={300} etiqueta={`Histograma de ${nombreFuente(fuente).toLowerCase()}`} onClick={(p) => p.data?.rango && setRango(p.data.rango)} />
          ) : <Skeleton className="h-72" />}
        </Card>

        <Card titulo="Diagramas de caja por grupo" subtitulo={<>{nombreFuente(fuente)} · puntos amarillos = atípicos (1,5·RIC) · <Pista>clic para filtrar</Pista></>} accion={<SqlButton clave="boxplot" />}>
          {opCajasGrupo ? (
            <Chart
              opcion={opCajasGrupo}
              alto={300}
              etiqueta="Diagramas de caja de cada paralelo"
              onClick={(p) => p.data?.clave && filtrar({ grupo: p.data.clave === grupo ? null : p.data.clave })}
            />
          ) : <Skeleton className="h-72" />}
        </Card>

        <Card titulo="¿Las prácticas difíciles bajan la nota?" subtitulo={`Mejor intento por grado de dificultad${grupo ? ` · paralelo ${paralelo}` : ''}`} accion={<SqlButton clave="boxplot" />}>
          {opCajasDificultad ? <Chart opcion={opCajasDificultad} alto={300} etiqueta="Diagramas de caja de las prácticas según su dificultad" /> : <Skeleton className="h-72" />}
        </Card>

        <Card titulo="Dificultad × modalidad" subtitulo="Media del mejor intento · ¿se rinde mejor en grupo?" accion={<SqlButton clave="dificultadModalidad" />}>
          {opDifMod ? <Chart opcion={opDifMod} alto={300} etiqueta="Barras agrupadas de la media de prácticas por dificultad y modalidad" /> : <Skeleton className="h-72" />}
        </Card>

        <Card titulo="Tabla de frecuencias" subtitulo="Nota final · todos los grupos" accion={<SqlButton clave="frecuencias" />}>
          {!frec.datos ? <Skeleton className="h-72" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Tabla de frecuencias de la nota final</caption>
                <thead className="text-xs text-tenue">
                  <tr className="text-right">
                    <th scope="col" className="py-2 text-left font-medium">Intervalo</th>
                    <th scope="col" className="py-2 font-medium"><abbr title="Marca de clase">xᵢ</abbr></th>
                    <th scope="col" className="py-2 font-medium"><abbr title="Frecuencia absoluta">fᵢ</abbr></th>
                    <th scope="col" className="py-2 font-medium"><abbr title="Frecuencia relativa">hᵢ</abbr></th>
                    <th scope="col" className="py-2 font-medium"><abbr title="Frecuencia absoluta acumulada">Fᵢ</abbr></th>
                    <th scope="col" className="py-2 font-medium"><abbr title="Frecuencia relativa acumulada">Hᵢ</abbr></th>
                  </tr>
                </thead>
                <tbody className="num">
                  {frec.datos.map((f) => (
                    <tr key={f.clase} className="border-t border-borde text-right">
                      <td className="py-1.5 text-left font-mono text-xs">{f.intervalo}</td>
                      <td className="py-1.5 text-tenue">{fmt(f.marca_clase)}</td>
                      <td className="py-1.5 font-medium">{fmt(f.fi)}</td>
                      <td className="py-1.5">{fmtPct(Number(f.hi) * 100)}</td>
                      <td className="py-1.5 text-tenue">{fmt(f.Fi)}</td>
                      <td className="py-1.5">
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-sutil" aria-hidden>
                            <div className="h-full rounded-full bg-acento-2" style={{ width: `${Number(f.Hi) * 100}%` }} />
                          </div>
                          {fmtPct(Number(f.Hi) * 100)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card titulo="Matriz de correlación (Pearson)" subtitulo="Violeta = suben juntas · rojo = una sube y la otra baja" accion={<SqlButton clave="correlaciones" />}>
          {opCorr ? <Chart opcion={opCorr} alto={330} etiqueta="Mapa de calor de las correlaciones entre variables de cada alumno" /> : <Skeleton className="h-80" />}
        </Card>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <Concepto titulo="Diagrama de caja">
          gráfico que resume una distribución con cinco números (mínimo, Q1, mediana, Q3 y máximo); la caja contiene el 50 % central de los datos y los puntos fuera de los bigotes son valores atípicos.
        </Concepto>
        <Concepto titulo="Coeficiente de correlación (r)">
          número entre −1 y 1 que mide qué tan fuerte es la relación lineal entre dos variables. Aquí aparece una <b>negativa</b>: quienes repiten más prácticas (intentos extra) tienden a sacar menos en los exámenes.
        </Concepto>
      </div>

      <AlumnosEnRango rango={rango} grupo={grupo} fuente={fuente} onCerrar={() => setRango(null)} />
    </>
  )
}
