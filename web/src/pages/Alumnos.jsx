import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { UserPlus, Pencil, Trash2, Download, Loader2 } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { useAuth } from '@/context/AuthContext'
import { useFicha } from '@/context/FichaContext'
import { Card, PageHeader, Button, Input, Select, Field, Modal, EstadoBadge, Badge, Skeleton, ErrorCaja, Concepto, cn } from '@/components/ui'
import { useToast } from '@/components/Toast'
import BotonEntrar from '@/components/BotonEntrar'
import SqlButton from '@/components/SqlButton'
import { ChipsGrupo } from '@/components/Filtros'
import { useTabla, Th, Paginacion, Buscador, Confirmar } from '@/components/Tabla'
import { fmt } from '@/lib/formato'
import { aCSV, descargar } from '@/lib/csv'

const VACIO = { matricula: null, nombre: '', ci: '', id_grupo: '' }
const normal = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

// Formulario de alta / edición (fuera del componente de página para no perder el foco al escribir)
function FormAlumno({ inicial, grupos, onCerrar }) {
  const toast = useToast()
  const esNuevo = !inicial?.matricula
  const [f, setF] = useState(inicial ?? VACIO)
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const cambiar = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const validar = () => {
    const e = {}
    if (!f.nombre.trim()) e.nombre = 'Escribe el nombre completo.'
    if (!/^[0-9]{5,10}$/.test(f.ci)) e.ci = 'Solo números, de 5 a 10 dígitos.'
    if (!f.id_grupo) e.id_grupo = 'Elige un grupo.'
    setErrores(e)
    return !Object.keys(e).length
  }

  const guardar = async (ev) => {
    ev.preventDefault()
    if (!validar()) return
    setGuardando(true)
    try {
      await api.guardarAlumno(f, esNuevo)
      toast(esNuevo ? `${f.nombre} inscrito en el grupo ${f.id_grupo}` : 'Datos del alumno actualizados')
      onCerrar()
    } catch (e) {
      // el trigger de cupo y las restricciones UNIQUE llegan aquí con un mensaje claro
      toast(e.message, 'error')
    }
    setGuardando(false)
  }

  return (
    <form onSubmit={guardar} className="space-y-4" noValidate>
      {!esNuevo && (
        <p className="text-xs text-tenue">Matrícula <Badge tono="acento">{f.matricula}</Badge> (clave primaria, no se cambia)</p>
      )}
      <Field label="Nombre completo" error={errores.nombre}>
        <Input value={f.nombre} onChange={cambiar('nombre')} maxLength={70} autoComplete="off" aria-invalid={!!errores.nombre} />
      </Field>
      <Field label="Carnet de identidad (CI)" error={errores.ci} ayuda="Único para cada alumno">
        <Input value={f.ci} onChange={cambiar('ci')} inputMode="numeric" maxLength={10} aria-invalid={!!errores.ci} />
      </Field>
      <Field label="Grupo" error={errores.id_grupo} ayuda="Si el grupo está lleno, el trigger de cupo lo impide">
        <Select value={f.id_grupo} onChange={cambiar('id_grupo')} aria-invalid={!!errores.id_grupo}>
          <option value="">Elegir…</option>
          {grupos.map((g) => {
            const lleno = g.cantidad_alumnos >= g.cupo && g.id_grupo !== inicial?.id_grupo
            return (
              <option key={g.id_grupo} value={g.id_grupo}>
                Paralelo {g.paralelo} ({g.id_grupo}) · {g.cantidad_alumnos}/{g.cupo}{lleno ? ' · lleno' : ''}
              </option>
            )
          })}
        </Select>
      </Field>
      {esNuevo && <p className="text-xs text-tenue">La matrícula se genera sola (MAT-000161, MAT-000162…).</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variante="secundario" onClick={onCerrar}>Cancelar</Button>
        <Button type="submit" disabled={guardando}>
          {guardando && <Loader2 size={15} className="animate-spin" />} {esNuevo ? 'Inscribir' : 'Guardar'}
        </Button>
      </div>
    </form>
  )
}

export default function Alumnos() {
  const { puedeEditar } = useAuth()
  const { abrirFicha } = useFicha()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const grupo = params.get('grupo')
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState('')
  const [editando, setEditando] = useState(null) // alumno | 'nuevo'
  const [borrando, setBorrando] = useState(null)

  const alumnos = useDatos(() => api.getAlumnos())
  const grupos = useDatos(() => api.getGrupos())

  const filtrados = useMemo(() => {
    const q = normal(busqueda)
    return (alumnos.datos ?? []).filter(
      (a) =>
        (!grupo || a.id_grupo === grupo) &&
        (!estado || a.estado === estado) &&
        (!q || normal(a.nombre).includes(q) || normal(a.matricula).includes(q) || String(a.ci).includes(q)),
    )
  }, [alumnos.datos, grupo, estado, busqueda])

  const tabla = useTabla(filtrados, { inicial: { col: 'matricula', asc: true }, valorDe: (f, k) => (f[k] == null ? null : isNaN(f[k]) ? f[k] : Number(f[k])) })

  const elegirGrupo = (g) => {
    const p = new URLSearchParams(params)
    if (g) p.set('grupo', g)
    else p.delete('grupo')
    setParams(p, { replace: true })
    tabla.reiniciar()
  }

  const exportar = () =>
    descargar(
      `alumnos${grupo ? `_${grupo}` : ''}.csv`,
      aCSV(filtrados, ['matricula', 'nombre', 'ci', 'id_grupo', 'paralelo', 'n_examenes', 'promedio_examenes', 'practicas_realizadas', 'intentos_extra', 'promedio_practicas', 'nota_final', 'estado']),
    )

  const eliminar = async () => {
    try {
      await api.eliminarAlumno(borrando.matricula)
      toast(`${borrando.nombre} fue dado de baja junto con sus notas`)
    } catch (e) {
      toast(e.message, 'error')
    }
    setBorrando(null)
  }

  const g = grupos.datos ?? []

  return (
    <>
      <PageHeader titulo="Alumnos" descripcion="Inscritos por grupo, con sus promedios de exámenes y prácticas. La nota final es 60 % exámenes + 40 % prácticas (mejor intento).">
        <Button variante="secundario" onClick={exportar} disabled={!filtrados.length}><Download size={15} /> Exportar CSV</Button>
        {puedeEditar ? (
          <Button onClick={() => setEditando('nuevo')}><UserPlus size={15} /> Nuevo alumno</Button>
        ) : <BotonEntrar />}
      </PageHeader>

      {/* Ocupación de cada grupo (cupo vs inscritos) */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {!grupos.datos
          ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)
          : g.map((x) => (
              <button
                key={x.id_grupo}
                onClick={() => elegirGrupo(grupo === x.id_grupo ? null : x.id_grupo)}
                aria-pressed={grupo === x.id_grupo}
                className={cn(
                  'rounded-2xl border bg-panel/80 p-4 text-left transition cursor-pointer',
                  grupo === x.id_grupo ? 'border-acento ring-2 ring-acento/25' : 'border-borde hover:border-acento/40',
                )}
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold">Paralelo {x.paralelo}</span>
                  <span className="num text-xs text-tenue">{x.cantidad_alumnos}/{x.cupo}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sutil" role="progressbar" aria-valuenow={Number(x.ocupacion_pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`Ocupación del paralelo ${x.paralelo}`}>
                  <div className={cn('h-full rounded-full', Number(x.ocupacion_pct) >= 100 ? 'bg-mal' : Number(x.ocupacion_pct) >= 90 ? 'bg-aviso' : 'bg-acento')} style={{ width: `${Math.min(100, x.ocupacion_pct)}%` }} />
                </div>
                <p className="mt-2 text-[11px] text-tenue">Promedio {fmt(x.promedio_final, 2)} · {fmt(x.pct_aprobados, 1)} % aprob.</p>
              </button>
            ))}
      </div>

      <Card className="p-0">
        <div className="flex flex-col gap-3 border-b border-borde p-3 lg:flex-row lg:items-center">
          <Buscador valor={busqueda} onCambiar={(v) => { setBusqueda(v); tabla.reiniciar() }} placeholder="Buscar por nombre, matrícula o CI" className="lg:w-80" />
          <div className="min-w-0 flex-1"><ChipsGrupo grupos={g} valor={grupo} onCambiar={elegirGrupo} /></div>
          <Select aria-label="Filtrar por estado" value={estado} onChange={(e) => { setEstado(e.target.value); tabla.reiniciar() }} className="py-1.5 text-xs lg:w-40">
            <option value="">Todos los estados</option>
            <option>Aprobado</option>
            <option>Reprobado</option>
            <option>Sin notas</option>
          </Select>
          <SqlButton clave="resumenAlumno" />
        </div>

        {alumnos.error && <div className="p-4"><ErrorCaja mensaje={alumnos.error} /></div>}
        {!alumnos.datos ? (
          <div className="space-y-2 p-4">{[...Array(8)].map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Lista de alumnos</caption>
              <thead className="bg-panel-2/60 text-left text-xs text-tenue">
                <tr>
                  <Th col="matricula" tabla={tabla}>Matrícula</Th>
                  <Th col="nombre" tabla={tabla}>Nombre</Th>
                  <Th col="ci" tabla={tabla} className="hidden md:table-cell">CI</Th>
                  <Th col="paralelo" tabla={tabla}>Grupo</Th>
                  <Th col="promedio_examenes" tabla={tabla} alinear="right" className="hidden sm:table-cell">Exámenes</Th>
                  <Th col="promedio_practicas" tabla={tabla} alinear="right" className="hidden sm:table-cell">Prácticas</Th>
                  <Th col="nota_final" tabla={tabla} alinear="right">Final</Th>
                  <Th col="estado" tabla={tabla} className="hidden md:table-cell">Estado</Th>
                  {puedeEditar && <th scope="col" className="px-3 py-2.5"><span className="sr-only">Acciones</span></th>}
                </tr>
              </thead>
              <tbody>
                {tabla.visibles.map((a) => (
                  <tr key={a.matricula} className="group border-t border-borde transition hover:bg-sutil/60">
                    <td className="num px-3 py-2 font-mono text-xs text-tenue">{a.matricula}</td>
                    <td className="px-3 py-2">
                      <button onClick={() => abrirFicha(a.matricula)} className="text-left font-medium hover:text-acento-suave hover:underline cursor-pointer">{a.nombre}</button>
                    </td>
                    <td className="num hidden px-3 py-2 text-tenue md:table-cell">{a.ci}</td>
                    <td className="px-3 py-2"><Badge>{a.paralelo}</Badge></td>
                    <td className="num hidden px-3 py-2 text-right sm:table-cell">{fmt(a.promedio_examenes, 2)}</td>
                    <td className="num hidden px-3 py-2 text-right sm:table-cell">
                      {fmt(a.promedio_practicas, 2)}
                      {a.intentos_extra > 0 && <span className="ml-1 text-[10px] text-aviso" title={`${a.intentos_extra} intentos extra`}>+{a.intentos_extra}</span>}
                    </td>
                    <td className={cn('num px-3 py-2 text-right font-semibold', a.estado === 'Aprobado' ? 'text-ok' : a.estado === 'Reprobado' ? 'text-mal' : 'text-tenue')}>{fmt(a.nota_final, 2)}</td>
                    <td className="hidden px-3 py-2 md:table-cell">{a.estado === 'Sin notas' ? <Badge>Sin notas</Badge> : <EstadoBadge estado={a.estado} />}</td>
                    {puedeEditar && (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <Button variante="fantasma" className="p-1.5" title={`Editar a ${a.nombre}`} onClick={() => setEditando(a)}><Pencil size={14} /></Button>
                        <Button variante="fantasma" className="p-1.5 hover:text-mal" title={`Dar de baja a ${a.nombre}`} onClick={() => setBorrando(a)}><Trash2 size={14} /></Button>
                      </td>
                    )}
                  </tr>
                ))}
                {!tabla.total && (
                  <tr><td colSpan={9} className="px-3 py-10 text-center text-tenue">Ningún alumno coincide con los filtros.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Paginacion tabla={tabla} unidad="alumnos" />
      </Card>

      <div className="mt-4">
        <Concepto titulo="Concepto clave">
          La <b>nota final</b> no se guarda en ninguna tabla: la calcula la vista <code>v_resumen_alumno</code> cada vez que se consulta.
          Un dato que se puede calcular a partir de otros se llama <b>dato derivado</b>; guardarlo aparte arriesgaría que quede desactualizado.
        </Concepto>
      </div>

      <Modal abierto={!!editando} onCerrar={() => setEditando(null)} titulo={editando === 'nuevo' ? 'Inscribir alumno' : 'Editar alumno'}>
        {editando && (
          <FormAlumno
            key={editando === 'nuevo' ? 'nuevo' : editando.matricula}
            inicial={editando === 'nuevo' ? { ...VACIO, id_grupo: grupo ?? '' } : { matricula: editando.matricula, nombre: editando.nombre, ci: editando.ci, id_grupo: editando.id_grupo }}
            grupos={g}
            onCerrar={() => setEditando(null)}
          />
        )}
      </Modal>

      <Confirmar abierto={!!borrando} titulo="Dar de baja al alumno" onCerrar={() => setBorrando(null)} onConfirmar={eliminar} textoBoton="Dar de baja">
        Se eliminará a <b className="text-texto">{borrando?.nombre}</b> ({borrando?.matricula}) y, por <b>ON DELETE CASCADE</b>, también todas sus notas de exámenes y prácticas.
        El historial de auditoría sí se conserva.
      </Confirmar>
    </>
  )
}
