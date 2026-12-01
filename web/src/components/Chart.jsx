// Envoltorio de Apache ECharts para React: sigue el tema (claro/oscuro) y formatea números con coma
// Importación modular: solo se incluyen los tipos de gráfico que usa el proyecto
// (la librería completa pesa ~1 MB; así el navegador descarga mucho menos).
import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart, ScatterChart, EffectScatterChart, BoxplotChart, HeatmapChart, RadarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, VisualMapComponent, RadarComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useTema, PALETAS } from '@/context/TemaContext'
import { fmt } from '@/lib/formato'

echarts.use([
  BarChart, LineChart, PieChart, ScatterChart, EffectScatterChart, BoxplotChart, HeatmapChart, RadarChart,
  GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, VisualMapComponent, RadarComponent,
  CanvasRenderer,
])

// Un tema de ECharts por cada modo, construido con la misma paleta que la web
const crearTema = (c) => ({
  color: [c.acento, c.acento2, c.ok, c.aviso, '#f472b6', '#60a5fa', c.mal],
  backgroundColor: 'transparent',
  textStyle: { fontFamily: 'Inter Variable, system-ui, sans-serif', color: c.tenue },
  grid: { left: 8, right: 16, top: 28, bottom: 8, containLabel: true },
  tooltip: {
    backgroundColor: c.tooltip,
    borderColor: c.tooltipBorde,
    textStyle: { color: c.texto, fontSize: 12 },
    extraCssText: 'border-radius:12px; box-shadow:0 10px 30px #0004;',
  },
  legend: { textStyle: { color: c.tenue }, icon: 'roundRect', itemWidth: 10, itemHeight: 10 },
  categoryAxis: {
    axisLine: { lineStyle: { color: c.borde } },
    axisTick: { show: false },
    axisLabel: { color: c.tenue },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisLabel: { color: c.tenue, formatter: (v) => fmt(v) },
    splitLine: { lineStyle: { color: c.grid } },
    nameTextStyle: { color: c.tenue },
  },
})
echarts.registerTheme('notas-oscuro', crearTema(PALETAS.oscuro))
echarts.registerTheme('notas-claro', crearTema(PALETAS.claro))

/**
 * <Chart opcion={...} alto={300} onClick={(params) => ...} etiqueta="Descripción para lectores de pantalla" />
 */
export default function Chart({ opcion, alto = 300, onClick, etiqueta }) {
  const { tema } = useTema()
  const ref = useRef(null)
  const grafico = useRef(null)
  const ultimaOpcion = useRef(opcion)
  const clic = useRef(onClick)
  ultimaOpcion.current = opcion
  clic.current = onClick

  const aplicar = (op) =>
    grafico.current?.setOption(
      {
        animationDuration: 900,
        animationEasing: 'cubicOut',
        ...op,
        // números de los tooltips con coma decimal, salvo que el gráfico traiga su propio formato
        tooltip: { valueFormatter: (v) => (typeof v === 'number' ? fmt(v) : v), ...(op.tooltip || {}) },
      },
      true,
    )

  // Crear el gráfico (y recrearlo si cambia el tema)
  useEffect(() => {
    const g = echarts.init(ref.current, `notas-${tema}`, { renderer: 'canvas' })
    grafico.current = g
    if (ultimaOpcion.current) aplicar(ultimaOpcion.current)
    g.on('click', (p) => clic.current?.(p))
    const ro = new ResizeObserver(() => g.resize())
    ro.observe(ref.current)
    return () => {
      ro.disconnect()
      g.dispose()
      grafico.current = null
    }
  }, [tema])

  useEffect(() => {
    if (opcion) aplicar(opcion)
  }, [opcion])

  return (
    <div
      ref={ref}
      role="img"
      aria-label={etiqueta}
      style={{ height: alto, width: '100%' }}
    />
  )
}
