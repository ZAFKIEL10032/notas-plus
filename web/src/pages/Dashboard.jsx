import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Users, GraduationCap, CheckCircle2, Sigma, X, MousePointerClick } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { useTema } from '@/context/TemaContext'
import { Card, PageHeader, Skeleton, ErrorCaja } from '@/components/ui'
import KpiCard from '@/components/KpiCard'
import Chart from '@/components/Chart'
import SqlButton from '@/components/SqlButton'
import AlumnosEnRango from '@/components/AlumnosEnRango'
import { ChipsGrupo, SelectorFuente } from '@/components/Filtros'
import { fmt } from '@/lib/formato'
import { FUENTES, nombreFuente, fmtFecha } from '@/lib/fuentes'

const Pista = ({ children }) => (
  <span className="inline-flex items-center gap-1 text-[11px] text-tenue"><MousePointerClick size={12} aria-hidden /> {children}</span>
)

export default function Dashboard() {
  const { c } = useTema()
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const grupo = params.get('grupo')
  const fuente = FUENTES.some((f) => f.id === params.get('fuente')) ? params.get('fuente') : 'final'
  const [rango, setRango] = useState(null)

  // Los filtros viven en la URL: se pueden compartir y el botón "atrás" funciona
  const filtrar = (cambios) => {
    const p = new URLSearchParams(params)
    Object.entries(cambios).forEach(([k, v]) => (v == null || (k === 'fuente' && v === 'final') ? p.delete(k) : p.set(k, v)))
    setParams(p, { replace: true })
  }

  const cat = useDatos(() => api.getCatalogos())
  const kpis = useDatos(() => api.getKpis(grupo, fuente), [grupo, fuente])
  const examenes = useDatos(() => api.getResumenExamen(grupo), [grupo])
  const grupos = useDatos(() => api.getResumenGrupo(fuente), [fuente])
  const hist = useDatos(() => api.histograma(grupo, 10, fuente), [grupo, fuente])

  const paralelo = cat.datos?.grupos.find((g) => g.id_grupo === grupo)?.paralelo
  const descripcionFiltro = `${nombreFuente(fuente)} · ${grupo ? `paralelo ${paralelo ?? grupo}` : 'todos los grupos'}`

  // ---- Gráfico 1: media y % de aprobados por examen (clic → sus notas) ----
  const opExamenes = useMemo(() => {
    if (!examenes.datos) return null
    const d = examenes.datos
    return {
      tooltip: {
        trigger: 'axis',
        formatter: (ps) => {
          const e = d[ps[0].dataIndex]
          return `<b>Examen ${e.nro_examen}</b> · ${fmtFecha(e.fecha)}<br/>${e.nro_preguntas} preguntas · ${fmt(e.n)} notas<br/>Media <b>${fmt(e.media, 2)}</b> · Aprobados <b>${fmt(e.pct_aprobados, 1)} %</b>`
        },
      },
      legend: { bottom: 0 },
      grid: { top: 36, bottom: 32 },
      xAxis: { type: 'category', data: d.map((e) => `${e.nro_examen}\n${e.nro_preguntas} preg.`), axisLabel: { interval: 0, fontSize: 11, lineHeight: 15 } },
      yAxis: [
        { type: 'value', name: 'Media', max: 100 },
        { type: 'value', name: '% aprob.', max: 100, splitLine: { show: false } },
      ],
      series: [
        {
          name: 'Nota media',
          type: 'bar',
          barWidth: '42%',
          data: d.map((e) => ({ value: Number(e.media), examen: e.nro_examen })),
          itemStyle: {
            borderRadius: [8, 8, 0, 0],
            color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: c.acentoClaro }, { offset: 1, color: c.acentoOscuro }] },
          },
          emphasis: { itemStyle: { shadowBlur: 16, shadowColor: c.acento } },
          markLine: {
            symbol: 'none',
            label: { formatter: 'Aprobación 51', color: c.aviso, position: 'insideStartTop' },
            lineStyle: { color: c.aviso, type: 'dashed' },
            data: [{ yAxis: 51 }],
          },
        },
        {
          name: '% aprobados',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 8,
          data: d.map((e) => Number(e.pct_aprobados)),
          lineStyle: { width: 3, color: c.acento2 },
          itemStyle: { color: c.acento2 },
        },
      ],
    }
  }, [examenes.datos, c])

  // ---- Gráfico 2: aprobados vs reprobados ----
  const opDona = useMemo(() => {
    if (!kpis.datos) return null
    const k = kpis.datos
    const total = Number(k.total_registros)
    const aprob = Math.round((total * Number(k.pct_aprobados)) / 100)
    const unidad = fuente === 'final' ? 'alumnos' : 'notas'
    return {
      tooltip: { trigger: 'item', valueFormatter: (v) => `${fmt(v)} ${unidad}` },
      series: [
        {
          type: 'pie',
          radius: ['62%', '85%'],
          padAngle: 3,
          itemStyle: { borderRadius: 8 },
          label: {
            show: true,
            position: 'center',
            formatter: `{a|${fmt(k.pct_aprobados, 1)} %}\n{b|aprobados}`,
            rich: { a: { fontSize: 30, fontWeight: 600, color: c.texto }, b: { fontSize: 12, color: c.tenue, padding: [6, 0, 0, 0] } },
          },
          data: [
            { name: 'Aprobados (≥ 51)', value: aprob, itemStyle: { color: c.ok } },
            { name: 'Reprobados', value: total - aprob, itemStyle: { color: c.mal } },
          ],
        },
      ],
    }
  }, [kpis.datos, c, fuente])

  // ---- Gráfico 3: distribución (clic → quiénes están en ese rango) ----
  const opHist = useMemo(() => {
    if (!hist.datos) return null
    return {
      tooltip: { trigger: 'axis', formatter: (p) => `${p[0].name}<br/><b>${fmt(p[0].value)}</b> ${fuente === 'final' ? 'alumnos' : 'notas'}<br/><span style="opacity:.7">Clic para ver quiénes</span>` },
      xAxis: { type: 'category', data: hist.datos.map((f) => f.intervalo), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', name: 'fi' },
      series: [
        {
          type: 'bar',
          barCategoryGap: '8%',
          data: hist.datos.map((f) => ({
            value: Number(f.fi),
            rango: { li: Number(f.li), ls: Number(f.ls) },
            itemStyle: { color: Number(f.ls) <= 50 ? c.mal + 'b3' : c.ok + 'b3', borderRadius: [6, 6, 0, 0] },
          })),
        },
      ],
    }
  }, [hist.datos, c, fuente])

  // ---- Gráfico 4: grupos (clic → filtrar el Dashboard por ese grupo) ----
  const opGrupos = useMemo(() => {
    if (!grupos.datos) return null
    const d = grupos.datos.filter((g) => Number(g.n) > 0)
    const medias = d.map((g) => Number(g.media))
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (ps) => {
          const g = d[ps[0].dataIndex]
          return `<b>Paralelo ${g.paralelo}</b> (${g.id_grupo})<br/>Media <b>${fmt(g.media, 2)}</b> · Aprobados ${fmt(g.pct_aprobados, 1)} %<br/>${fmt(g.n)} ${fuente === 'final' ? 'alumnos' : 'notas'}`
        },
      },
      grid: { left: 8, right: 44, top: 8 },
      xAxis: { type: 'value', min: Math.max(0, Math.floor(Math.min(...medias) / 5) * 5 - 5), max: Math.min(100, Math.ceil(Math.max(...medias) / 5) * 5 + 5) },
      yAxis: { type: 'category', inverse: true, data: d.map((g) => `Paralelo ${g.paralelo}`), axisLabel: { fontSize: 11 } },
      series: [
        {
          type: 'bar',
          barWidth: 16,
          data: d.map((g) => ({ value: Number(g.media), grupo: g.id_grupo, itemStyle: { opacity: grupo && g.id_grupo !== grupo ? 0.3 : 1 } })),
          itemStyle: { borderRadius: 8, color: { type: 'linear', x: 0, y: 0, x2: 1, y2: 0, colorStops: [{ offset: 0, color: c.acento2Oscuro }, { offset: 1, color: c.acento2 }] } },
          label: { show: true, position: 'right', color: c.texto, fontSize: 11, formatter: (p) => fmt(p.value, 2) },
        },
      ],
    }
  }, [grupos.datos, grupo, c, fuente])

  const k = kpis.datos
  const contexto = `${grupo}-${fuente}`
  const unidad = fuente === 'final' ? 'alumnos con nota' : fuente === 'examenes' ? 'notas de examen' : 'prácticas (mejor intento)'

  return (
    <>
      <PageHeader titulo="Dashboard" descripcion="Panorama del rendimiento en exámenes y prácticas. Todo se calcula en PostgreSQL y se actualiza solo cuando cambia una nota." />

      {/* Filtros globales */}
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-borde bg-panel/60 p-3 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <ChipsGrupo grupos={cat.datos?.grupos} valor={grupo} onCambiar={(g) => filtrar({ grupo: g })} />
        </div>
        <div className="flex items-center gap-2">
          <SelectorFuente valor={fuente} onCambiar={(f) => filtrar({ fuente: f })} />
          {(grupo || fuente !== 'final') && (
            <button onClick={() => filtrar({ grupo: null, fuente: null })} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-tenue hover:bg-sutil hover:text-texto cursor-pointer">
              <X size={13} /> Quitar filtros
            </button>
          )}
        </div>
      </div>

      {kpis.error && <ErrorCaja mensaje={kpis.error} />}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {!k ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)
        ) : (
          <>
            <KpiCard indice={0} contexto={contexto} titulo="Alumnos" valor={Number(k.total_alumnos)} icono={Users} tono="cian" detalle={`${fmt(k.total_registros)} ${unidad}`} />
            <KpiCard indice={1} contexto={contexto} titulo="Promedio" valor={Number(k.promedio)} decimales={2} icono={GraduationCap} detalle={`Mediana ${fmt(k.mediana, 2)}`} />
            <KpiCard indice={2} contexto={contexto} titulo="Aprobados" valor={Number(k.pct_aprobados)} decimales={1} sufijo="%" icono={CheckCircle2} tono="ok" detalle="Nota ≥ 51" />
            <KpiCard indice={3} contexto={contexto} titulo="Desviación est." valor={Number(k.desviacion)} decimales={2} icono={Sigma} tono="aviso" mayorEsMejor={false} detalle={`Rango ${fmt(k.minimo)} – ${fmt(k.maximo)}`} />
          </>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          titulo="Rendimiento por examen"
          subtitulo={<>Media (barras) y % de aprobados (línea){grupo ? ` · paralelo ${paralelo}` : ''} · <Pista>clic en una barra para ver sus notas</Pista></>}
          accion={<SqlButton clave="resumenExamen" />}
        >
          {opExamenes ? (
            <Chart
              opcion={opExamenes}
              alto={320}
              etiqueta="Gráfico de barras de la nota media y el porcentaje de aprobados de cada examen"
              onClick={(p) => p.data?.examen && navegar(`/evaluaciones?examen=${p.data.examen}${grupo ? `&grupo=${grupo}` : ''}`)}
            />
          ) : <Skeleton className="h-80" />}
        </Card>
        <Card titulo="Aprobados vs reprobados" subtitulo={descripcionFiltro} accion={<SqlButton clave="kpis" />}>
          {opDona ? <Chart opcion={opDona} alto={320} etiqueta={`Porcentaje de aprobados: ${fmt(k?.pct_aprobados, 1)} %`} /> : <Skeleton className="h-80" />}
        </Card>
        <Card
          className="lg:col-span-2"
          titulo={`Distribución · ${nombreFuente(fuente)}`}
          subtitulo={<>{descripcionFiltro} · rojo = por debajo de 50 · <Pista>clic en una barra para ver quiénes</Pista></>}
          accion={<SqlButton clave="histograma" />}
        >
          {opHist ? (
            <Chart opcion={opHist} alto={280} etiqueta="Histograma de las notas por intervalos de 10 puntos" onClick={(p) => p.data?.rango && setRango(p.data.rango)} />
          ) : <Skeleton className="h-72" />}
        </Card>
        <Card titulo="Promedio por grupo" subtitulo={<>{nombreFuente(fuente)} · <Pista>clic para filtrar</Pista></>} accion={<SqlButton clave="resumenGrupo" />}>
          {opGrupos ? (
            <Chart
              opcion={opGrupos}
              alto={280}
              etiqueta="Gráfico de barras del promedio de cada paralelo"
              onClick={(p) => p.data?.grupo && filtrar({ grupo: grupo === p.data.grupo ? null : p.data.grupo })}
            />
          ) : <Skeleton className="h-72" />}
        </Card>
      </div>

      <AlumnosEnRango rango={rango} grupo={grupo} fuente={fuente} onCerrar={() => setRango(null)} />
    </>
  )
}
