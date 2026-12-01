// Importación masiva de notas (exámenes o prácticas) desde CSV, con vista previa y validación
import { useRef, useState } from 'react'
import { Upload, FileDown, CheckCircle2, XCircle, Loader2, FileSpreadsheet } from 'lucide-react'
import { api } from '@/services/api'
import { Modal, Button, Badge, ErrorCaja, cn } from './ui'
import { useToast } from './Toast'
import { FORMATOS, parsearCSV, validarFilas, plantillaCSV, descargar } from '@/lib/csv'
import { fmt } from '@/lib/formato'

export default function ImportarNotas({ tipo, abierto, onCerrar, alumnos, catalogo }) {
  const toast = useToast()
  const input = useRef(null)
  const [archivo, setArchivo] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [importando, setImportando] = useState(false)
  const formato = FORMATOS[tipo]

  const cerrar = () => {
    setArchivo(null)
    setResultado(null)
    onCerrar()
  }

  const leer = async (file) => {
    if (!file) return
    setArchivo(file.name)
    setResultado(validarFilas(tipo, parsearCSV(await file.text()), alumnos ?? [], catalogo ?? { examenes: [], practicas: [] }))
  }

  const validas = resultado?.filas?.filter((f) => !f.errores.length) ?? []
  const invalidas = resultado?.filas?.filter((f) => f.errores.length) ?? []

  const importar = async () => {
    setImportando(true)
    try {
      const datos = validas.map((f) => f.datos)
      const n = tipo === 'examen' ? await api.importarNotasExamen(datos) : await api.importarNotasPractica(datos)
      toast(`${n} notas importadas · las estadísticas ya se recalcularon`)
      cerrar()
    } catch (e) {
      toast(e.message, 'error')
    }
    setImportando(false)
  }

  return (
    <Modal abierto={abierto} onCerrar={cerrar} titulo={`Importar ${formato.nombre} desde CSV`} ancho="max-w-3xl">
      {!resultado ? (
        <>
          <button
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); leer(e.dataTransfer.files[0]) }}
            className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-borde bg-panel-2/50 px-6 py-12 text-center transition hover:border-acento/60 hover:bg-acento/5 cursor-pointer"
          >
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-acento/15 text-acento-suave"><Upload size={22} /></span>
            <span className="font-medium">Arrastra tu archivo aquí o haz clic para elegirlo</span>
            <span className="text-xs text-tenue">Formato CSV · separado por coma o punto y coma · en Excel: Archivo → Guardar como → CSV</span>
          </button>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => leer(e.target.files[0])} />

          <div className="mt-5 rounded-xl border border-borde bg-panel-2 p-4 text-sm">
            <p className="font-medium">Columnas que debe tener</p>
            <p className="mt-1 font-mono text-xs text-acento-suave">{formato.columnas.join('; ')}</p>
            <ul className="mt-2 list-disc pl-5 text-xs text-tenue">
              <li>La <b>matrícula</b> del alumno y el código {tipo === 'examen' ? 'del examen (E01…)' : 'de la práctica (P01…)'} deben existir.</li>
              {tipo === 'examen' ? (
                <li>Si el alumno ya tiene nota en ese examen, se <b>actualiza</b>; si no, se <b>crea</b>.</li>
              ) : (
                <li>Cada fecha es un <b>intento</b>: la misma práctica en otra fecha se guarda como un intento nuevo (cuenta el mejor).</li>
              )}
            </ul>
            <Button variante="secundario" className="mt-3" onClick={() => descargar(`plantilla_${tipo}s.csv`, plantillaCSV(tipo, alumnos, catalogo))}>
              <FileDown size={15} /> Descargar plantilla
            </Button>
          </div>
        </>
      ) : resultado.error ? (
        <>
          <ErrorCaja mensaje={resultado.error} />
          <Button variante="secundario" className="mt-4" onClick={() => setResultado(null)}>Elegir otro archivo</Button>
        </>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <FileSpreadsheet size={16} className="text-tenue" aria-hidden />
            <span className="font-medium">{archivo}</span>
            <Badge tono="ok"><CheckCircle2 size={12} /> {validas.length} válidas</Badge>
            {invalidas.length > 0 && <Badge tono="mal"><XCircle size={12} /> {invalidas.length} con errores (se omiten)</Badge>}
          </div>
          <div className="max-h-80 overflow-auto rounded-xl border border-borde">
            <table className="w-full text-xs">
              <caption className="sr-only">Vista previa de la importación</caption>
              <thead className="sticky top-0 bg-panel-2 text-left text-tenue">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Línea</th>
                  <th scope="col" className="px-3 py-2 font-medium">Alumno</th>
                  <th scope="col" className="px-3 py-2 font-medium">Evaluación</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Nota</th>
                  <th scope="col" className="px-3 py-2 font-medium">Revisión</th>
                </tr>
              </thead>
              <tbody>
                {resultado.filas.map((f) => (
                  <tr key={f.linea} className={cn('border-t border-borde', f.errores.length && 'bg-mal/5')}>
                    <td className="num px-3 py-1.5 text-tenue">{f.linea}</td>
                    <td className="px-3 py-1.5">{f.alumno}</td>
                    <td className="px-3 py-1.5 text-tenue">{f.evaluacion}</td>
                    <td className="num px-3 py-1.5 text-right font-medium">{fmt(f.nota)}</td>
                    <td className="px-3 py-1.5">{f.errores.length ? <span className="text-mal">{f.errores.join(' · ')}</span> : <span className="text-ok">OK</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variante="secundario" onClick={() => setResultado(null)}>Elegir otro archivo</Button>
            <Button onClick={importar} disabled={!validas.length || importando}>
              {importando ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} Importar {validas.length} notas
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
}
