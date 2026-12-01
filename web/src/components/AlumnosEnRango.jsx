// Al hacer clic en una barra del histograma: quiénes tienen notas en ese intervalo
import { useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { useFicha } from '@/context/FichaContext'
import { Modal, Skeleton, cn } from './ui'
import { fmt } from '@/lib/formato'
import { nombreFuente } from '@/lib/fuentes'

const cargar = (fuente) =>
  fuente === 'examenes'
    ? api.getNotasExamen().then((xs) => xs.map((x) => ({ ...x, y: Number(x.nota), detalle: `Examen ${x.nro_examen}` })))
    : fuente === 'practicas'
      ? api.getNotasPractica().then((xs) => xs.filter((x) => x.es_mejor_intento).map((x) => ({ ...x, y: Number(x.nota), detalle: `${x.cod_practica} · ${x.titulo}` })))
      : api.getAlumnos().then((xs) => xs.filter((x) => x.nota_final != null).map((x) => ({ ...x, alumno: x.nombre, y: Number(x.nota_final), detalle: x.estado })))

export default function AlumnosEnRango({ rango, grupo, fuente = 'final', onCerrar }) {
  const { abrirFicha } = useFicha()
  const datos = useDatos(() => (rango ? cargar(fuente) : Promise.resolve([])), [rango, fuente])

  const lista = useMemo(() => {
    if (!rango || !datos.datos) return []
    const vistos = new Set()
    return datos.datos
      .filter((x) => (!grupo || x.id_grupo === grupo) && x.y >= rango.li && (x.y < rango.ls || (rango.ls === 100 && x.y <= 100)))
      // con "prácticas" un alumno puede tener varias: se muestra una vez por evaluación
      .filter((x) => { const k = `${x.matricula}|${x.detalle}`; if (vistos.has(k)) return false; vistos.add(k); return true })
      .sort((a, b) => b.y - a.y)
  }, [datos.datos, rango, grupo])

  const titulo = rango ? `${nombreFuente(fuente)} entre ${rango.li} y ${rango.ls}${grupo ? ` · grupo ${grupo}` : ''}` : ''

  return (
    <Modal abierto={!!rango} onCerrar={onCerrar} titulo={titulo} ancho="max-w-xl">
      {datos.cargando && !datos.datos ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          <p className="mb-3 text-xs text-tenue">{lista.length} {fuente === 'final' ? 'alumnos' : 'notas'} · clic en un nombre para abrir su ficha</p>
          <ul className="max-h-[55vh] divide-y divide-borde overflow-auto rounded-xl border border-borde">
            {lista.map((x) => (
              <li key={`${x.matricula}|${x.detalle}`}>
                <button
                  onClick={() => abrirFicha(x.matricula)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition hover:bg-sutil cursor-pointer"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{x.alumno}</span>
                    <span className="block truncate text-xs text-tenue">{x.matricula} · grupo {x.id_grupo} · {x.detalle}</span>
                  </span>
                  <span className={cn('num font-semibold', x.y >= 51 ? 'text-ok' : 'text-mal')}>{fmt(x.y)}</span>
                  <ChevronRight size={15} className="text-tenue" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  )
}
