// Ficha de un alumno: sus notas de exámenes y prácticas comparadas con el curso,
// un radar de perfil y el historial de cambios (tabla de auditoría).
import { useMemo } from 'react'
import { History, Repeat, Users } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { useTema } from '@/context/TemaContext'
import { Modal, Badge, EstadoBadge, Skeleton, ErrorCaja, cn } from './ui'
import Chart from './Chart'
import { fmt, fmtDelta } from '@/lib/formato'
import { fmtFecha } from '@/lib/fuentes'

function Dato({ titulo, valor, detalle }) {
  return (
    <div className="rounded-xl border border-borde bg-panel-2 p-3">
      <p className="text-[11px] uppercase tracking-wider text-tenue">{titulo}</p>
      <p className="num mt-1 text-xl font-semibold">{valor}</p>
      {detalle && <p className="text-[11px] text-tenue">{detalle}</p>}
    </div>
  )
}

export default function FichaAlumno({ matricula, onCerrar }) {
  const { c } = useTema()
  const alumno = useDatos(() => (matricula ? api.getAlumno(matricula) : Promise.resolve(null)), [matricula])
  const ficha = useDatos(() => (matricula ? api.fichaAlumno(matricula) : Promise.resolve([])), [matricula])
  const historial = useDatos(() => (matricula ? api.getAuditoriaAlumno(matricula) : Promise.resolve([])), [matricula])

  const a = alumno.datos
  const filas = useMemo(() => ficha.datos ?? [], [ficha.datos])

  const opRadar = useMemo(() => {
    if (filas.length < 3) return null
    return {
      tooltip: {},
      legend: { bottom: 0 },
      radar: {
        radius: '62%',
        indicator: filas.map((f) => ({ name: f.codigo, max: 100 })),
        axisName: { color: c.tenue, fontSize: 11 },
        splitLine: { lineStyle: { color: c.grid } },
        splitArea: { show: false },
        axisLine: { lineStyle: { color: c.borde } },
      },
      series: [
        {
          type: 'radar',
          data: [
            { name: 'Alumno', value: filas.map((f) => Number(f.nota)), areaStyle: { opacity: 0.25 }, lineStyle: { color: c.acento }, itemStyle: { color: c.acento } },
            { name: 'Promedio del curso', value: filas.map((f) => Number(f.promedio_curso)), lineStyle: { color: c.acento2, type: 'dashed' }, itemStyle: { color: c.acento2 } },
          ],
        },
      ],
    }
  }, [filas, c])

  return (
    <Modal abierto={!!matricula} onCerrar={onCerrar} titulo={a ? a.nombre : 'Ficha del alumno'} ancho="max-w-3xl">
      {alumno.error && <ErrorCaja mensaje={alumno.error} />}
      {!a ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-tenue">
            <Badge tono="acento">{a.matricula}</Badge>
            <span>CI {a.ci}</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1"><Users size={12} aria-hidden /> Grupo {a.id_grupo} (paralelo {a.paralelo})</span>
            {a.estado !== 'Sin notas' && <EstadoBadge estado={a.estado} />}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Dato titulo="Nota final" valor={fmt(a.nota_final, 2)} detalle="60 % ex. + 40 % pr." />
            <Dato titulo="Exámenes" valor={fmt(a.promedio_examenes, 2)} detalle={`${a.n_examenes} rendidos`} />
            <Dato titulo="Prácticas" valor={fmt(a.promedio_practicas, 2)} detalle={`${a.practicas_realizadas} realizadas`} />
            <Dato titulo="Intentos extra" valor={a.intentos_extra} detalle="prácticas repetidas" />
          </div>

          {opRadar && (
            <div className="mt-4 rounded-xl border border-borde p-2">
              <Chart opcion={opRadar} alto={280} etiqueta={`Radar del rendimiento de ${a.nombre} comparado con el promedio del curso`} />
            </div>
          )}

          <div className="mt-4 overflow-x-auto rounded-xl border border-borde">
            <table className="w-full text-sm">
              <caption className="sr-only">Notas de {a.nombre}</caption>
              <thead className="bg-panel-2 text-left text-xs text-tenue">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Evaluación</th>
                  <th scope="col" className="hidden px-3 py-2 font-medium sm:table-cell">Fecha</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Nota</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Curso</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Dif.</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={`${f.tipo}-${f.codigo}`} className="border-t border-borde">
                    <td className="px-3 py-2">
                      <span className="font-medium">{f.codigo}</span>{' '}
                      <span className="text-xs text-tenue">{f.descripcion}</span>
                      {f.intentos > 1 && (
                        <Badge tono="aviso" className="ml-1.5"><Repeat size={10} aria-hidden /> {f.intentos} intentos</Badge>
                      )}
                    </td>
                    <td className="hidden px-3 py-2 text-xs text-tenue sm:table-cell">{fmtFecha(f.fecha)}</td>
                    <td className={cn('num px-3 py-2 text-right font-semibold', Number(f.nota) >= 51 ? 'text-ok' : 'text-mal')}>{fmt(f.nota)}</td>
                    <td className="num px-3 py-2 text-right text-tenue">{fmt(f.promedio_curso, 2)}</td>
                    <td className={cn('num px-3 py-2 text-right text-xs', Number(f.diferencia) >= 0 ? 'text-ok' : 'text-mal')}>{fmtDelta(f.diferencia, 2)}</td>
                  </tr>
                ))}
                {!filas.length && !ficha.cargando && (
                  <tr><td colSpan={5} className="px-3 py-6 text-center text-tenue">Todavía no tiene notas.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-tenue"><History size={13} aria-hidden /> Historial de cambios (trigger de auditoría)</p>
            {historial.error ? (
              <p className="text-xs text-tenue">Inicia sesión como docente para ver el historial.</p>
            ) : historial.datos?.length ? (
              <ul className="space-y-1 text-xs">
                {historial.datos.map((h) => (
                  <li key={h.id} className="flex flex-wrap gap-x-2 rounded-lg bg-panel-2 px-3 py-1.5">
                    <Badge tono={h.operacion === 'DELETE' ? 'mal' : h.operacion === 'INSERT' ? 'ok' : 'neutro'}>{h.operacion}</Badge>
                    <span>{h.evaluacion}</span>
                    <span className="num">{fmt(h.nota_anterior)} → {fmt(h.nota_nueva)}</span>
                    <span className="ml-auto text-tenue">{new Date(h.fecha).toLocaleString('es-BO')} · {h.usuario}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-tenue">Sin cambios registrados.</p>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}
