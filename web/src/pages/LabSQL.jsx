import { useState } from 'react'
import { Play, Table2, FunctionSquare, Zap, Loader2 } from 'lucide-react'
import { motion } from 'motion/react'
import { api, MODO_DEMO } from '@/services/api'
import { Card, PageHeader, Button, Badge, ErrorCaja, Concepto, cn } from '@/components/ui'
import { BloqueSQL } from '@/components/SqlButton'
import { SQL } from '@/lib/sqlSnippets'

// Cada recurso de la base y cómo ejecutarlo desde la web
const RECURSOS = [
  { clave: 'resumenAlumno', tipo: 'Vista', icono: Table2, correr: async () => (await api.getAlumnos()).slice(0, 10) },
  { clave: 'mejorPractica', tipo: 'Vista', icono: Table2, correr: async () => (await api.getNotasPractica()).filter((x) => x.nro_intento > 1).slice(0, 10) },
  { clave: 'grupos', tipo: 'Vista', icono: Table2, correr: () => api.getGrupos() },
  { clave: 'resumenPractica', tipo: 'Vista', icono: Table2, correr: () => api.getResumenPractica() },
  { clave: 'dificultadModalidad', tipo: 'Vista', icono: Table2, correr: () => api.getDificultadModalidad() },
  { clave: 'frecuencias', tipo: 'Vista', icono: Table2, correr: () => api.getFrecuencias() },
  { clave: 'correlaciones', tipo: 'Vista', icono: Table2, correr: async () => (await api.getCorrelaciones()).filter((c) => c.variable_y === 'promedio_examenes') },
  { clave: 'kpis', tipo: 'Función', icono: FunctionSquare, correr: () => api.getKpis('G01', 'examenes') },
  { clave: 'resumenExamen', tipo: 'Función', icono: FunctionSquare, correr: () => api.getResumenExamen() },
  { clave: 'resumenGrupo', tipo: 'Función', icono: FunctionSquare, correr: () => api.getResumenGrupo('practicas') },
  { clave: 'histograma', tipo: 'Función', icono: FunctionSquare, correr: () => api.histograma(null, 10, 'final') },
  { clave: 'boxplot', tipo: 'Función', icono: FunctionSquare, correr: () => api.boxplot(null, 'practicas', 'dificil') },
  { clave: 'regresion', tipo: 'Función', icono: FunctionSquare, correr: () => api.regresion('promedio_practicas') },
  { clave: 'predecir', tipo: 'Función', icono: FunctionSquare, correr: async () => ({ x: 70, prediccion: await api.predecir(70) }) },
  { clave: 'ficha', tipo: 'Función', icono: FunctionSquare, correr: () => api.fichaAlumno('MAT-000001') },
  { clave: 'cupo', tipo: 'Trigger', icono: Zap, correr: async () => (await api.getGrupos()).map(({ id_grupo, paralelo, cupo, cantidad_alumnos, ocupacion_pct }) => ({ id_grupo, paralelo, cupo, cantidad_alumnos, ocupacion_pct })) },
  { clave: 'auditoria', tipo: 'Trigger', icono: Zap, correr: () => api.getAuditoria(10) },
]

const formatear = (v) =>
  v === null || v === undefined ? <span className="text-tenue">null</span>
  : Array.isArray(v) ? `{${v.join(', ')}}`
  : typeof v === 'object' ? JSON.stringify(v).slice(0, 60) + '…'
  : String(v)

function Resultado({ datos }) {
  const filas = Array.isArray(datos) ? datos : [datos]
  if (!filas.length) return <p className="text-sm text-tenue">La consulta no devolvió filas.</p>
  const columnas = Object.keys(filas[0])
  return (
    <div className="max-h-80 overflow-auto rounded-xl border border-borde">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-panel-2 text-left text-tenue">
          <tr>{columnas.map((c) => <th key={c} className="whitespace-nowrap px-3 py-2 font-medium">{c}</th>)}</tr>
        </thead>
        <tbody className="num font-mono">
          {filas.map((f, i) => (
            <tr key={i} className="border-t border-borde">
              {columnas.map((c) => <td key={c} className="whitespace-nowrap px-3 py-1.5">{formatear(f[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function LabSQL() {
  const [sel, setSel] = useState(RECURSOS[0])
  const [res, setRes] = useState(null)
  const [error, setError] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [tiempo, setTiempo] = useState(null)

  const ejecutar = async () => {
    setCargando(true)
    setError(null)
    const t0 = performance.now()
    try {
      setRes(await sel.correr())
      setTiempo(Math.round(performance.now() - t0))
    } catch (e) {
      setError(e.message)
    }
    setCargando(false)
  }

  const s = SQL[sel.clave]
  const tonos = { Vista: 'acento', Función: 'ok', Tabla: 'neutro', Trigger: 'aviso' }

  return (
    <>
      <PageHeader titulo="Laboratorio SQL" descripcion="Todo lo que muestra la web sale de estas vistas, funciones y triggers de PostgreSQL. Elige uno, mira su código y ejecútalo en vivo." />

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card className="p-2">
          <ul className="flex flex-col gap-1">
            {RECURSOS.map((r) => (
              <li key={r.clave}>
                <button
                  onClick={() => { setSel(r); setRes(null); setError(null) }}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition cursor-pointer', sel.clave === r.clave ? 'bg-acento/15 text-texto' : 'text-tenue hover:bg-sutil hover:text-texto')}
                >
                  <r.icono size={16} className="shrink-0" />
                  <span className="flex-1 truncate font-mono text-xs">{SQL[r.clave].titulo.replace(/^(Vista|Función|Tabla|Trigger) /, '')}</span>
                  <Badge tono={tonos[r.tipo]}>{r.tipo}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Card titulo={s.titulo} subtitulo={<>Desde la web: <code className="text-acento-suave">{s.llamada}</code></>} accion={
            <Button onClick={ejecutar} disabled={cargando}>
              {cargando ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} Ejecutar
            </Button>
          }>
            <BloqueSQL codigo={s.codigo} />
          </Card>

          {error && <ErrorCaja mensaje={error} />}
          {res && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <Card titulo="Resultado" subtitulo={`${Array.isArray(res) ? res.length : 1} fila(s) · ${tiempo} ms · ${MODO_DEMO ? 'modo demo (JS)' : 'PostgreSQL / Supabase'}`}>
                <Resultado datos={res} />
              </Card>
            </motion.div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <Concepto titulo="Vista">consulta SQL guardada con nombre que se usa como si fuera una tabla; no guarda datos propios, los calcula cada vez que se consulta.</Concepto>
            <Concepto titulo="Trigger">función que la base ejecuta automáticamente cuando ocurre un INSERT, UPDATE o DELETE en una tabla, sin que nadie la llame.</Concepto>
          </div>
        </div>
      </div>
    </>
  )
}
