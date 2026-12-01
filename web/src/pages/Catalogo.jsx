// Catálogo: grupos (con cupo), exámenes, prácticas (y quién las diseñó) y profesores
import { useState } from 'react'
import { Plus, Pencil, Trash2, Loader2, Users, FileText, ClipboardCheck, GraduationCap } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { useAuth } from '@/context/AuthContext'
import { Card, PageHeader, Button, Input, Select, Field, Modal, Badge, Skeleton, ErrorCaja, Concepto, cn } from '@/components/ui'
import { useToast } from '@/components/Toast'
import BotonEntrar from '@/components/BotonEntrar'
import SqlButton from '@/components/SqlButton'
import { Confirmar } from '@/components/Tabla'
import { fmt } from '@/lib/formato'
import { DIFICULTADES, MODALIDADES, fmtFecha, nombreDificultad, nombreModalidad } from '@/lib/fuentes'

// ------------------------------------------------------------------
// Descripción de cada entidad: campos del formulario y cómo se guarda
// ------------------------------------------------------------------
const ENTIDADES = {
  grupo: {
    nombre: 'grupo',
    clave: 'id_grupo',
    campos: [
      { k: 'id_grupo', label: 'Código', ayuda: 'Ej.: G05 (máx. 3 caracteres)', max: 3, soloNuevo: true, mayus: true },
      { k: 'paralelo', label: 'Paralelo', ayuda: 'Una letra mayúscula, única', max: 1, mayus: true },
      { k: 'cupo', label: 'Cupo', ayuda: 'Máximo de alumnos (no puede ser menor que los inscritos)', tipo: 'numero' },
    ],
    guardar: (f, nuevo) => api.guardarGrupo(f, nuevo),
    eliminar: (f) => api.eliminarGrupo(f.id_grupo),
  },
  examen: {
    nombre: 'examen',
    clave: 'nro_examen',
    campos: [
      { k: 'nro_examen', label: 'Número', ayuda: 'Ej.: E05', max: 3, soloNuevo: true, mayus: true },
      { k: 'nro_preguntas', label: 'Nro. de preguntas', tipo: 'numero' },
      { k: 'fecha', label: 'Fecha', tipo: 'fecha' },
    ],
    guardar: (f, nuevo) => api.guardarExamen(f, nuevo),
    eliminar: (f) => api.eliminarExamen(f.nro_examen),
  },
  practica: {
    nombre: 'práctica',
    clave: 'cod_practica',
    campos: [
      { k: 'cod_practica', label: 'Código', ayuda: 'Ej.: P09', max: 3, soloNuevo: true, mayus: true },
      { k: 'titulo', label: 'Título', max: 80, ancho: true },
      { k: 'grado_dificultad', label: 'Dificultad', opciones: DIFICULTADES },
      { k: 'modalidad', label: 'Modalidad', opciones: MODALIDADES },
    ],
    guardar: (f, nuevo) => api.guardarPractica(f, nuevo, f.profesores ?? []),
    eliminar: (f) => api.eliminarPractica(f.cod_practica),
  },
  profesor: {
    nombre: 'profesor',
    clave: 'dni',
    campos: [
      { k: 'dni', label: 'DNI', max: 10, soloNuevo: true },
      { k: 'nombre', label: 'Nombre completo', max: 70, ancho: true },
      { k: 'telefono', label: 'Teléfono', ayuda: '7 u 8 dígitos', max: 8 },
    ],
    guardar: (f, nuevo) => api.guardarProfesor(f, nuevo),
    eliminar: (f) => api.eliminarProfesor(f.dni),
  },
}

const VALORES_NUEVOS = {
  grupo: { id_grupo: '', paralelo: '', cupo: 40 },
  examen: { nro_examen: '', nro_preguntas: 20, fecha: new Date().toLocaleDateString('sv') },
  practica: { cod_practica: '', titulo: '', grado_dificultad: 'medio', modalidad: 'individual', profesores: [] },
  profesor: { dni: '', nombre: '', telefono: '' },
}

function Formulario({ tipo, inicial, esNuevo, profesores, onCerrar }) {
  const toast = useToast()
  const ent = ENTIDADES[tipo]
  const [f, setF] = useState(inicial)
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  const guardar = async (e) => {
    e.preventDefault()
    const vacio = ent.campos.find((c) => (c.soloNuevo ? esNuevo : true) && String(f[c.k] ?? '').trim() === '')
    if (vacio) return setError(`Completa el campo "${vacio.label}".`)
    setError(null)
    setGuardando(true)
    try {
      await ent.guardar(f, esNuevo)
      toast(esNuevo ? `Se creó ${tipo === 'practica' ? 'la' : 'el'} ${ent.nombre} ${f[ent.clave]}` : 'Cambios guardados')
      onCerrar()
    } catch (err) {
      setError(err.message)
    }
    setGuardando(false)
  }

  return (
    <form onSubmit={guardar} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        {ent.campos.map((c) => (
          <div key={c.k} className={cn(c.ancho && 'col-span-2')}>
            <Field label={c.label} ayuda={c.ayuda}>
              {c.opciones ? (
                <Select value={f[c.k]} onChange={(e) => setF({ ...f, [c.k]: e.target.value })}>
                  {c.opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </Select>
              ) : (
                <Input
                  type={c.tipo === 'fecha' ? 'date' : 'text'}
                  inputMode={c.tipo === 'numero' ? 'numeric' : undefined}
                  maxLength={c.max}
                  disabled={c.soloNuevo && !esNuevo}
                  value={f[c.k] ?? ''}
                  onChange={(e) => setF({ ...f, [c.k]: c.mayus ? e.target.value.toUpperCase() : e.target.value })}
                />
              )}
            </Field>
          </div>
        ))}
      </div>

      {tipo === 'practica' && (
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-tenue">Diseñada por (tabla profesor_practica)</legend>
          <div className="flex flex-wrap gap-1.5">
            {profesores.map((p) => {
              const marcado = f.profesores?.includes(p.dni)
              return (
                <button
                  type="button"
                  key={p.dni}
                  aria-pressed={marcado}
                  onClick={() => setF({ ...f, profesores: marcado ? f.profesores.filter((d) => d !== p.dni) : [...(f.profesores ?? []), p.dni] })}
                  className={cn('rounded-full border px-3 py-1 text-xs transition cursor-pointer', marcado ? 'border-acento bg-acento/15 text-acento-suave' : 'border-borde text-tenue hover:text-texto')}
                >
                  {p.nombre}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {error && <ErrorCaja mensaje={error} />}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variante="secundario" onClick={onCerrar}>Cancelar</Button>
        <Button type="submit" disabled={guardando}>{guardando && <Loader2 size={15} className="animate-spin" />} {esNuevo ? 'Crear' : 'Guardar'}</Button>
      </div>
    </form>
  )
}

// Acciones de cada fila (editar / borrar)
function Acciones({ etiqueta, onEditar, onBorrar }) {
  return (
    <span className="whitespace-nowrap">
      <Button variante="fantasma" className="p-1.5" title={`Editar ${etiqueta}`} onClick={onEditar}><Pencil size={14} /></Button>
      <Button variante="fantasma" className="p-1.5 hover:text-mal" title={`Eliminar ${etiqueta}`} onClick={onBorrar}><Trash2 size={14} /></Button>
    </span>
  )
}

function Tabla({ cabeceras, children, vacio }) {
  return (
    <div className="-mx-5 -mb-5 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-y border-borde bg-panel-2/60 text-left text-xs text-tenue">
          <tr>{cabeceras.map((h, i) => <th key={i} scope="col" className={cn('px-4 py-2 font-medium', h.derecha && 'text-right')}>{h.t ?? h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {vacio && <p className="px-4 py-6 text-center text-sm text-tenue">{vacio}</p>}
    </div>
  )
}

const Fila = ({ children }) => <tr className="border-t border-borde first:border-t-0 transition hover:bg-sutil/60">{children}</tr>
const Td = ({ children, className }) => <td className={cn('px-4 py-2', className)}>{children}</td>

export default function Catalogo() {
  const { puedeEditar } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState(null) // { tipo, inicial, esNuevo }
  const [borrar, setBorrar] = useState(null) // { tipo, fila, texto }

  const grupos = useDatos(() => api.getGrupos())
  const examenes = useDatos(() => api.getResumenExamen())
  const practicas = useDatos(() => api.getResumenPractica())
  const profesores = useDatos(() => api.getProfesores())
  const asignaciones = useDatos(() => api.getProfesorPractica())

  const nuevo = (tipo) => setForm({ tipo, inicial: { ...VALORES_NUEVOS[tipo] }, esNuevo: true })
  const editar = (tipo, fila) => {
    const inicial = Object.fromEntries(ENTIDADES[tipo].campos.map((c) => [c.k, c.tipo === 'fecha' ? String(fila[c.k]).slice(0, 10) : fila[c.k]]))
    if (tipo === 'practica') inicial.profesores = (asignaciones.datos ?? []).filter((a) => a.cod_practica === fila.cod_practica).map((a) => a.dni)
    setForm({ tipo, inicial, esNuevo: false })
  }
  const pedirBorrado = (tipo, fila, texto) => setBorrar({ tipo, fila, texto })
  const confirmarBorrado = async () => {
    try {
      await ENTIDADES[borrar.tipo].eliminar(borrar.fila)
      toast('Eliminado')
    } catch (e) {
      toast(e.message, 'error')
    }
    setBorrar(null)
  }

  const BotonNuevo = ({ tipo }) =>
    puedeEditar ? <Button variante="secundario" className="px-2.5 py-1.5 text-xs" onClick={() => nuevo(tipo)}><Plus size={14} /> Nuevo</Button> : null
  const accion = (tipo, clave) => (
    <div className="flex items-center gap-2">
      <SqlButton clave={clave} />
      <BotonNuevo tipo={tipo} />
    </div>
  )
  const cargando = (d) => (d.error ? <ErrorCaja mensaje={d.error} /> : <Skeleton className="h-40" />)

  return (
    <>
      <PageHeader titulo="Catálogo" descripcion="Grupos, exámenes, prácticas y profesores: los datos de referencia sobre los que se registran las notas.">
        {!puedeEditar && <BotonEntrar />}
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* ---------------- Grupos ---------------- */}
        <Card titulo={<span className="inline-flex items-center gap-2"><Users size={15} aria-hidden /> Grupos</span>} subtitulo="La cantidad de alumnos se cuenta; el cupo lo protege un trigger" accion={accion('grupo', 'grupos')}>
          {!grupos.datos ? cargando(grupos) : (
            <Tabla cabeceras={['Grupo', 'Paralelo', 'Ocupación', { t: 'Promedio', derecha: true }, ...(puedeEditar ? [''] : [])]}>
              {grupos.datos.map((g) => (
                <Fila key={g.id_grupo}>
                  <Td className="font-mono text-xs">{g.id_grupo}</Td>
                  <Td><Badge tono="acento">{g.paralelo}</Badge></Td>
                  <Td className="min-w-40">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sutil">
                        <div className={cn('h-full rounded-full', Number(g.ocupacion_pct) >= 100 ? 'bg-mal' : Number(g.ocupacion_pct) >= 90 ? 'bg-aviso' : 'bg-acento')} style={{ width: `${Math.min(100, g.ocupacion_pct)}%` }} />
                      </div>
                      <span className="num text-xs text-tenue">{g.cantidad_alumnos}/{g.cupo}</span>
                    </div>
                  </Td>
                  <Td className="num text-right">{fmt(g.promedio_final, 2)}</Td>
                  {puedeEditar && <Td className="text-right"><Acciones etiqueta={`el grupo ${g.id_grupo}`} onEditar={() => editar('grupo', g)} onBorrar={() => pedirBorrado('grupo', g, `el grupo ${g.id_grupo} (paralelo ${g.paralelo})`)} /></Td>}
                </Fila>
              ))}
            </Tabla>
          )}
        </Card>

        {/* ---------------- Exámenes ---------------- */}
        <Card titulo={<span className="inline-flex items-center gap-2"><FileText size={15} aria-hidden /> Exámenes</span>} subtitulo="Un examen con notas no se puede borrar (ON DELETE RESTRICT)" accion={accion('examen', 'resumenExamen')}>
          {!examenes.datos ? cargando(examenes) : (
            <Tabla cabeceras={['Nro.', 'Fecha', { t: 'Preguntas', derecha: true }, { t: 'Notas', derecha: true }, { t: 'Media', derecha: true }, ...(puedeEditar ? [''] : [])]}>
              {examenes.datos.map((e) => (
                <Fila key={e.nro_examen}>
                  <Td className="font-medium">{e.nro_examen}</Td>
                  <Td className="whitespace-nowrap text-xs text-tenue">{fmtFecha(e.fecha)}</Td>
                  <Td className="num text-right">{e.nro_preguntas}</Td>
                  <Td className="num text-right text-tenue">{fmt(e.n)}</Td>
                  <Td className={cn('num text-right font-medium', Number(e.media) >= 51 ? 'text-ok' : 'text-mal')}>{fmt(e.media, 2)}</Td>
                  {puedeEditar && <Td className="text-right"><Acciones etiqueta={`el examen ${e.nro_examen}`} onEditar={() => editar('examen', e)} onBorrar={() => pedirBorrado('examen', e, `el examen ${e.nro_examen}`)} /></Td>}
                </Fila>
              ))}
            </Tabla>
          )}
        </Card>

        {/* ---------------- Prácticas ---------------- */}
        <Card className="xl:col-span-2" titulo={<span className="inline-flex items-center gap-2"><ClipboardCheck size={15} aria-hidden /> Prácticas</span>} subtitulo="Media del mejor intento de cada alumno · repeticiones = intentos extra" accion={accion('practica', 'resumenPractica')}>
          {!practicas.datos ? cargando(practicas) : (
            <Tabla cabeceras={['Cód.', 'Título', 'Dificultad', 'Modalidad', 'Diseñada por', { t: 'Media', derecha: true }, { t: 'Repet.', derecha: true }, ...(puedeEditar ? [''] : [])]}>
              {practicas.datos.map((p) => (
                <Fila key={p.cod_practica}>
                  <Td className="font-medium">{p.cod_practica}</Td>
                  <Td className="min-w-48">{p.titulo}</Td>
                  <Td><Badge tono={p.grado_dificultad === 'dificil' ? 'mal' : p.grado_dificultad === 'medio' ? 'aviso' : 'ok'}>{nombreDificultad(p.grado_dificultad)}</Badge></Td>
                  <Td className="text-xs text-tenue">{nombreModalidad(p.modalidad)}</Td>
                  <Td className="text-xs text-tenue">{p.disenada_por ?? '—'}</Td>
                  <Td className={cn('num text-right font-medium', Number(p.media) >= 51 ? 'text-ok' : 'text-mal')}>{fmt(p.media, 2)}</Td>
                  <Td className="num text-right text-tenue">{fmt(p.repeticiones)}</Td>
                  {puedeEditar && <Td className="text-right"><Acciones etiqueta={`la práctica ${p.cod_practica}`} onEditar={() => editar('practica', p)} onBorrar={() => pedirBorrado('practica', p, `la práctica ${p.cod_practica} · ${p.titulo}`)} /></Td>}
                </Fila>
              ))}
            </Tabla>
          )}
        </Card>

        {/* ---------------- Profesores ---------------- */}
        <Card titulo={<span className="inline-flex items-center gap-2"><GraduationCap size={15} aria-hidden /> Profesores</span>} subtitulo="Relación N:M con prácticas (tabla profesor_practica)" accion={accion('profesor', 'resumenPractica')}>
          {!profesores.datos ? cargando(profesores) : (
            <Tabla cabeceras={['DNI', 'Nombre', 'Teléfono', { t: 'Prácticas', derecha: true }, { t: 'Media', derecha: true }, ...(puedeEditar ? [''] : [])]}>
              {profesores.datos.map((p) => (
                <Fila key={p.dni}>
                  <Td className="num font-mono text-xs">{p.dni}</Td>
                  <Td className="whitespace-nowrap font-medium">{p.nombre}</Td>
                  <Td className="num whitespace-nowrap text-xs text-tenue">{p.telefono}</Td>
                  <Td className="num text-right">{p.practicas_disenadas}</Td>
                  <Td className="num text-right">{fmt(p.media_en_sus_practicas, 2)}</Td>
                  {puedeEditar && <Td className="text-right"><Acciones etiqueta={`a ${p.nombre}`} onEditar={() => editar('profesor', p)} onBorrar={() => pedirBorrado('profesor', p, `a ${p.nombre}`)} /></Td>}
                </Fila>
              ))}
            </Tabla>
          )}
        </Card>

        <div className="flex flex-col justify-center gap-3">
          <Concepto titulo="Concepto clave">
            Una relación <b>muchos a muchos (N:M)</b> —un profesor diseña varias prácticas y una práctica puede tener varios autores— no cabe en una columna:
            se resuelve con una <b>tabla intermedia</b> (<code>profesor_practica</code>) cuya clave primaria combina las dos claves foráneas.
          </Concepto>
          <Concepto titulo="Integridad referencial">
            <code>ON DELETE CASCADE</code> borra en cadena (un alumno → sus notas) y <code>ON DELETE RESTRICT</code> lo impide (un examen que ya tiene notas). Se elige según si el dato hijo tiene sentido sin el padre.
          </Concepto>
        </div>
      </div>

      <Modal abierto={!!form} onCerrar={() => setForm(null)} titulo={form ? `${form.esNuevo ? 'Nuevo' : 'Editar'} ${ENTIDADES[form.tipo].nombre}` : ''}>
        {form && <Formulario key={`${form.tipo}-${form.inicial[ENTIDADES[form.tipo].clave]}`} {...form} profesores={profesores.datos ?? []} onCerrar={() => setForm(null)} />}
      </Modal>

      <Confirmar abierto={!!borrar} titulo="Confirmar eliminación" onCerrar={() => setBorrar(null)} onConfirmar={confirmarBorrado}>
        ¿Eliminar {borrar?.texto}? Si tiene registros relacionados, la base de datos lo impedirá y te lo dirá.
      </Confirmar>
    </>
  )
}
