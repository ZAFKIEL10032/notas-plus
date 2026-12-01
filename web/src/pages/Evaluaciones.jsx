import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Trash2, Upload, Download, Loader2, History, Repeat, Star, FileText, ClipboardCheck } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { useAuth } from '@/context/AuthContext'
import { useFicha } from '@/context/FichaContext'
import { Card, PageHeader, Button, Input, Select, Field, Modal, EstadoBadge, Badge, Skeleton, ErrorCaja, Concepto, cn } from '@/components/ui'
import { useToast } from '@/components/Toast'
import BotonEntrar from '@/components/BotonEntrar'
import SqlButton from '@/components/SqlButton'
import CeldaEditable from '@/components/CeldaEditable'
import ImportarNotas from '@/components/ImportarNotas'
import { ChipsGrupo } from '@/components/Filtros'
import { useTabla, Th, Paginacion, Buscador } from '@/components/Tabla'
import { fmt } from '@/lib/formato'
import { fmtFecha, nombreDificultad, nombreModalidad } from '@/lib/fuentes'
import { aCSV, descargar } from '@/lib/csv'

const normal = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const hoy = () => new Date().toLocaleDateString('sv') // AAAA-MM-DD en hora local

// ------------------------------------------------------------------
// Formulario "Registrar nota" (examen o práctica)
// ------------------------------------------------------------------
function FormNota({ tipo, alumnos, catalogo, inicial, onCerrar }) {
  const toast = useToast()
  const esExamen = tipo === 'examen'
  const [f, setF] = useState({ matricula: '', codigo: inicial ?? '', fecha: hoy(), nota: '' })
  const [buscar, setBuscar] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  const opciones = useMemo(() => {
    const q = normal(buscar)
    return alumnos.filter((a) => !q || normal(a.nombre).includes(q) || normal(a.matricula).includes(q)).slice(0, 60)
  }, [alumnos, buscar])

  const guardar = async (e) => {
    e.preventDefault()
    const nota = Number(String(f.nota).replace(',', '.'))
    if (!f.matricula || !f.codigo) return setError('Elige el alumno y la evaluación.')
    if (f.nota === '' || Number.isNaN(nota) || nota < 0 || nota > 100) return setError('La nota debe estar entre 0 y 100.')
    if (!esExamen && !f.fecha) return setError('Indica la fecha del intento.')
    setError(null)
    setGuardando(true)
    try {
      if (esExamen) await api.guardarNotaExamen({ matricula: f.matricula, nro_examen: f.codigo, nota }, true)
      else await api.guardarNotaPractica({ matricula: f.matricula, cod_practica: f.codigo, fecha: f.fecha, nota }, true)
      toast('Nota registrada · las estadísticas ya se recalcularon')
      onCerrar()
    } catch (err) {
      setError(err.message)
    }
    setGuardando(false)
  }

  return (
    <form onSubmit={guardar} className="space-y-4" noValidate>
      <Field label="Alumno">
        <Input placeholder="Filtrar por nombre o matrícula…" value={buscar} onChange={(e) => setBuscar(e.target.value)} className="mb-2" aria-label="Filtrar la lista de alumnos" />
        <Select value={f.matricula} onChange={(e) => setF({ ...f, matricula: e.target.value })} aria-label="Alumno">
          <option value="">Elegir alumno… ({opciones.length}{opciones.length === 60 ? '+' : ''})</option>
          {opciones.map((a) => <option key={a.matricula} value={a.matricula}>{a.matricula} · {a.nombre} · {a.paralelo}</option>)}
        </Select>
      </Field>
      <div className={cn('grid gap-3', esExamen ? 'grid-cols-2' : 'grid-cols-3')}>
        <Field label={esExamen ? 'Examen' : 'Práctica'}>
          <Select value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })}>
            <option value="">Elegir…</option>
            {esExamen
              ? catalogo.examenes.map((x) => <option key={x.nro_examen} value={x.nro_examen}>{x.nro_examen} · {fmtFecha(x.fecha)}</option>)
              : catalogo.practicas.map((x) => <option key={x.cod_practica} value={x.cod_practica}>{x.cod_practica} · {x.titulo}</option>)}
          </Select>
        </Field>
        {!esExamen && (
          <Field label="Fecha del intento">
            <Input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
          </Field>
        )}
        <Field label="Nota (0–100)">
          <Input inputMode="decimal" value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} />
        </Field>
      </div>
      {!esExamen && <p className="text-xs text-tenue">Si el alumno ya hizo esta práctica en otra fecha, se guarda como un <b>intento nuevo</b>; para la nota final cuenta el mejor.</p>}
      {error && <ErrorCaja mensaje={error} />}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variante="secundario" onClick={onCerrar}>Cancelar</Button>
        <Button type="submit" disabled={guardando}>{guardando && <Loader2 size={15} className="animate-spin" />} Registrar</Button>
      </div>
    </form>
  )
}

// ------------------------------------------------------------------
// Últimos cambios (tabla auditoria_notas, la llena un trigger)
// ------------------------------------------------------------------
function UltimosCambios() {
  const { abrirFicha } = useFicha()
  const audit = useDatos(() => api.getAuditoria(12))
  return (
    <Card titulo="Últimos cambios" subtitulo="Registrados por el trigger de auditoría" accion={<SqlButton clave="auditoria" />}>
      {audit.error ? (
        <p className="text-xs text-tenue">Inicia sesión como docente para ver el historial.</p>
      ) : !audit.datos ? (
        <Skeleton className="h-40" />
      ) : !audit.datos.length ? (
        <p className="flex items-center gap-2 text-xs text-tenue"><History size={14} aria-hidden /> Todavía no hay cambios. Edita una nota y aparecerá aquí.</p>
      ) : (
        <ul className="space-y-1.5 text-xs">
          {audit.datos.map((h) => (
            <li key={h.id} className="rounded-lg bg-panel-2 px-3 py-2">
              <div className="flex items-center gap-2">
                <Badge tono={h.operacion === 'DELETE' ? 'mal' : h.operacion === 'INSERT' ? 'ok' : 'neutro'}>{h.operacion}</Badge>
                <button onClick={() => abrirFicha(h.matricula)} className="font-mono hover:text-acento-suave cursor-pointer">{h.matricula}</button>
                <span className="text-tenue">{h.evaluacion}</span>
                <span className="num ml-auto font-medium">{fmt(h.nota_anterior)} → {fmt(h.nota_nueva)}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-tenue">{new Date(h.fecha).toLocaleString('es-BO')} · {h.usuario}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ------------------------------------------------------------------
export default function Evaluaciones() {
  const { puedeEditar } = useAuth()
  const { abrirFicha } = useFicha()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const tipo = params.get('tab') === 'practicas' ? 'practica' : 'examen'
  const esExamen = tipo === 'examen'
  const grupo = params.get('grupo')
  const codigo = params.get(esExamen ? 'examen' : 'practica') ?? ''
  const [busqueda, setBusqueda] = useState('')
  const [soloMejor, setSoloMejor] = useState(false)
  const [nuevo, setNuevo] = useState(false)
  const [importar, setImportar] = useState(false)

  const cambiarParams = (cambios) => {
    const p = new URLSearchParams(params)
    Object.entries(cambios).forEach(([k, v]) => (v == null || v === '' ? p.delete(k) : p.set(k, v)))
    setParams(p, { replace: true })
  }

  const cat = useDatos(() => api.getCatalogos())
  const alumnos = useDatos(() => api.getAlumnos())
  const notas = useDatos(() => (esExamen ? api.getNotasExamen() : api.getNotasPractica()), [esExamen])

  const filtradas = useMemo(() => {
    const q = normal(busqueda)
    return (notas.datos ?? []).filter(
      (n) =>
        (!grupo || n.id_grupo === grupo) &&
        (!codigo || (esExamen ? n.nro_examen : n.cod_practica) === codigo) &&
        (esExamen || !soloMejor || n.es_mejor_intento) &&
        (!q || normal(n.alumno).includes(q) || normal(n.matricula).includes(q)),
    )
  }, [notas.datos, grupo, codigo, busqueda, soloMejor, esExamen])

  const tabla = useTabla(filtradas, { porPagina: 20, valorDe: (f, k) => (k === 'nota' ? Number(f.nota) : f[k]) })
  const reiniciar = (fn) => (...a) => { fn(...a); tabla.reiniciar() }

  // ---- Editar en el lugar, con "Deshacer" ----
  const guardarNota = async (n, nueva) => {
    const anterior = Number(n.nota)
    const datos = esExamen
      ? { matricula: n.matricula, nro_examen: n.nro_examen }
      : { matricula: n.matricula, cod_practica: n.cod_practica, fecha: String(n.fecha).slice(0, 10) }
    const guardar = (nota) => (esExamen ? api.guardarNotaExamen({ ...datos, nota }, false) : api.guardarNotaPractica({ ...datos, nota }, false))
    try {
      await guardar(nueva)
      toast(`${n.alumno}: ${fmt(anterior)} → ${fmt(nueva)}`, 'ok', {
        texto: 'Deshacer',
        alPulsar: () => guardar(anterior).then(() => toast('Cambio deshecho')).catch((e) => toast(e.message, 'error')),
      })
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  // ---- Eliminar, con "Deshacer" (vuelve a insertar la misma fila) ----
  const eliminar = async (n) => {
    const fecha = String(n.fecha).slice(0, 10)
    try {
      if (esExamen) await api.eliminarNotaExamen(n.matricula, n.nro_examen)
      else await api.eliminarNotaPractica(n.matricula, n.cod_practica, fecha)
      toast(`Nota de ${n.alumno} eliminada`, 'ok', {
        texto: 'Deshacer',
        alPulsar: () =>
          (esExamen
            ? api.guardarNotaExamen({ matricula: n.matricula, nro_examen: n.nro_examen, nota: Number(n.nota) }, true)
            : api.guardarNotaPractica({ matricula: n.matricula, cod_practica: n.cod_practica, fecha, nota: Number(n.nota) }, true)
          ).then(() => toast('Nota restaurada')).catch((e) => toast(e.message, 'error')),
      })
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const exportar = () => {
    const filas = filtradas.map((n) => ({ ...n, fecha: String(n.fecha).slice(0, 10) }))
    descargar(
      `notas_${esExamen ? 'examenes' : 'practicas'}${grupo ? `_${grupo}` : ''}${codigo ? `_${codigo}` : ''}.csv`,
      aCSV(filas, esExamen ? ['matricula', 'alumno', 'id_grupo', 'nro_examen', 'fecha', 'nota', 'estado'] : ['matricula', 'alumno', 'id_grupo', 'cod_practica', 'titulo', 'fecha', 'nro_intento', 'nota', 'estado']),
    )
  }

  const catalogo = cat.datos ?? { grupos: [], examenes: [], practicas: [] }
  const evaluacion = esExamen ? catalogo.examenes.find((x) => x.nro_examen === codigo) : catalogo.practicas.find((x) => x.cod_practica === codigo)
  const columnas = esExamen ? 6 : 8

  return (
    <>
      <PageHeader titulo="Evaluaciones" descripcion="Notas de exámenes y de prácticas. Haz clic en una nota para editarla: el cambio se audita y las estadísticas se recalculan al instante.">
        <Button variante="secundario" onClick={exportar} disabled={!filtradas.length}><Download size={15} /> Exportar</Button>
        {puedeEditar ? (
          <>
            <Button variante="secundario" onClick={() => setImportar(true)}><Upload size={15} /> Importar CSV</Button>
            <Button onClick={() => setNuevo(true)}><Plus size={15} /> Registrar nota</Button>
          </>
        ) : <BotonEntrar />}
      </PageHeader>

      {/* Pestañas */}
      <div role="tablist" aria-label="Tipo de evaluación" className="mb-4 inline-flex rounded-xl border border-borde bg-panel-2 p-1">
        {[
          { id: 'examen', texto: 'Exámenes', icono: FileText },
          { id: 'practica', texto: 'Prácticas', icono: ClipboardCheck },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tipo === t.id}
            onClick={() => { cambiarParams({ tab: t.id === 'practica' ? 'practicas' : null, examen: null, practica: null }); setBusqueda(''); tabla.reiniciar() }}
            className={cn('inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-medium transition cursor-pointer', tipo === t.id ? 'bg-acento text-white shadow' : 'text-tenue hover:text-texto')}
          >
            <t.icono size={15} aria-hidden /> {t.texto}
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card className="min-w-0 p-0">
          <div className="flex flex-col gap-3 border-b border-borde p-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <Buscador valor={busqueda} onCambiar={reiniciar(setBusqueda)} placeholder="Buscar alumno o matrícula" className="lg:w-72" />
              <Select
                aria-label={esExamen ? 'Filtrar por examen' : 'Filtrar por práctica'}
                value={codigo}
                onChange={(e) => { cambiarParams({ [esExamen ? 'examen' : 'practica']: e.target.value }); tabla.reiniciar() }}
                className="py-1.5 text-xs lg:w-64"
              >
                <option value="">{esExamen ? 'Todos los exámenes' : 'Todas las prácticas'}</option>
                {esExamen
                  ? catalogo.examenes.map((x) => <option key={x.nro_examen} value={x.nro_examen}>{x.nro_examen} · {x.nro_preguntas} preguntas · {fmtFecha(x.fecha)}</option>)
                  : catalogo.practicas.map((x) => <option key={x.cod_practica} value={x.cod_practica}>{x.cod_practica} · {x.titulo}</option>)}
              </Select>
              {!esExamen && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-tenue">
                  <input type="checkbox" checked={soloMejor} onChange={(e) => { setSoloMejor(e.target.checked); tabla.reiniciar() }} className="accent-[var(--color-acento)]" />
                  Solo el mejor intento
                </label>
              )}
              <div className="lg:ml-auto"><SqlButton clave={esExamen ? 'resumenExamen' : 'mejorPractica'} /></div>
            </div>
            <ChipsGrupo grupos={catalogo.grupos} valor={grupo} onCambiar={(g) => { cambiarParams({ grupo: g }); tabla.reiniciar() }} />
            {evaluacion && (
              <p className="text-xs text-tenue">
                {esExamen
                  ? <>Examen <b className="text-texto">{evaluacion.nro_examen}</b> · {evaluacion.nro_preguntas} preguntas · {fmtFecha(evaluacion.fecha)}</>
                  : <><b className="text-texto">{evaluacion.titulo}</b> · dificultad {nombreDificultad(evaluacion.grado_dificultad).toLowerCase()} · {nombreModalidad(evaluacion.modalidad).toLowerCase()}</>}
              </p>
            )}
          </div>

          {notas.error && <div className="p-4"><ErrorCaja mensaje={notas.error} /></div>}
          {!notas.datos ? (
            <div className="space-y-2 p-4">{[...Array(10)].map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Notas de {esExamen ? 'exámenes' : 'prácticas'}</caption>
                <thead className="bg-panel-2/60 text-left text-xs text-tenue">
                  <tr>
                    <Th col="alumno" tabla={tabla}>Alumno</Th>
                    <Th col="paralelo" tabla={tabla} className="hidden sm:table-cell">Grupo</Th>
                    <Th col={esExamen ? 'nro_examen' : 'cod_practica'} tabla={tabla}>{esExamen ? 'Examen' : 'Práctica'}</Th>
                    <Th col="fecha" tabla={tabla} className="hidden md:table-cell">Fecha</Th>
                    {!esExamen && <Th col="nro_intento" tabla={tabla} className="hidden md:table-cell">Intento</Th>}
                    {!esExamen && <Th col="grado_dificultad" tabla={tabla} className="hidden lg:table-cell">Dificultad</Th>}
                    <Th col="nota" tabla={tabla} alinear="right">Nota</Th>
                    <Th col="estado" tabla={tabla} className="hidden sm:table-cell">Estado</Th>
                    {puedeEditar && <th scope="col" className="px-3 py-2.5"><span className="sr-only">Acciones</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {tabla.visibles.map((n) => {
                    const clave = esExamen ? `${n.matricula}|${n.nro_examen}` : `${n.matricula}|${n.cod_practica}|${n.fecha}`
                    return (
                      <tr key={clave} className="border-t border-borde transition hover:bg-sutil/60">
                        <td className="px-3 py-2">
                          <button onClick={() => abrirFicha(n.matricula)} className="text-left hover:text-acento-suave cursor-pointer">
                            <span className="block font-medium">{n.alumno}</span>
                            <span className="block font-mono text-[11px] text-tenue">{n.matricula}</span>
                          </button>
                        </td>
                        <td className="hidden px-3 py-2 sm:table-cell"><Badge>{n.paralelo}</Badge></td>
                        <td className="px-3 py-2">
                          <span className="font-medium">{esExamen ? n.nro_examen : n.cod_practica}</span>
                          {!esExamen && <span className="hidden text-xs text-tenue 2xl:inline"> · {n.titulo}</span>}
                        </td>
                        <td className="hidden px-3 py-2 text-xs text-tenue md:table-cell">{fmtFecha(n.fecha)}</td>
                        {!esExamen && (
                          <td className="hidden px-3 py-2 md:table-cell">
                            <span className="inline-flex items-center gap-1 text-xs">
                              {n.nro_intento > 1 ? <Badge tono="aviso"><Repeat size={10} aria-hidden /> {n.nro_intento}.º</Badge> : <span className="text-tenue">1.º</span>}
                              {n.es_mejor_intento && <Star size={12} className="fill-aviso text-aviso" aria-label="Mejor intento (cuenta para la nota)" />}
                            </span>
                          </td>
                        )}
                        {!esExamen && <td className="hidden px-3 py-2 text-xs text-tenue lg:table-cell">{nombreDificultad(n.grado_dificultad)}</td>}
                        <td className={cn('px-3 py-2 text-right font-semibold', Number(n.nota) >= 51 ? 'text-ok' : 'text-mal')}>
                          <CeldaEditable valor={Number(n.nota)} etiqueta={`Nota de ${n.alumno} en ${esExamen ? n.nro_examen : n.cod_practica}`} editable={puedeEditar} onGuardar={(v) => guardarNota(n, v)} />
                        </td>
                        <td className="hidden px-3 py-2 sm:table-cell"><EstadoBadge estado={n.estado} /></td>
                        {puedeEditar && (
                          <td className="px-3 py-2 text-right">
                            <Button variante="fantasma" className="p-1.5 hover:text-mal" title={`Eliminar la nota de ${n.alumno}`} onClick={() => eliminar(n)}><Trash2 size={14} /></Button>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                  {!tabla.total && <tr><td colSpan={columnas + 2} className="px-3 py-10 text-center text-tenue">No hay notas con esos filtros.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          <Paginacion tabla={tabla} unidad="notas" />
        </Card>

        <div className="flex flex-col gap-4">
          <UltimosCambios />
          <Concepto titulo="Concepto clave">
            {esExamen ? (
              <>La clave primaria de <code>alumno_examen</code> es <b>(matrícula, nro_examen)</b>: un alumno tiene <b>una sola nota</b> por examen. Si intentas registrar otra, la base la rechaza.</>
            ) : (
              <>La clave primaria de <code>alumno_practica</code> incluye la <b>fecha</b>: el mismo alumno puede repetir una práctica en otro día. Cada fila es un <b>intento</b> y la vista <code>v_mejor_practica</code> se queda con el mejor (<code>MAX</code>).</>
            )}
          </Concepto>
        </div>
      </div>

      <Modal abierto={nuevo} onCerrar={() => setNuevo(false)} titulo={esExamen ? 'Registrar nota de examen' : 'Registrar intento de práctica'} ancho="max-w-xl">
        {nuevo && <FormNota tipo={tipo} alumnos={alumnos.datos ?? []} catalogo={catalogo} inicial={codigo} onCerrar={() => setNuevo(false)} />}
      </Modal>
      <ImportarNotas tipo={tipo} abierto={importar} onCerrar={() => setImportar(false)} alumnos={alumnos.datos} catalogo={catalogo} />
    </>
  )
}
