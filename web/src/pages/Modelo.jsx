// Página "Modelo de datos": diagrama entidad-relación interactivo del modelo Gestión de Exámenes
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound, Link2, Sparkles, Zap, Table2, Eye, ArrowRight, MousePointerClick } from 'lucide-react'
import { api } from '@/services/api'
import { useDatos } from '@/hooks/useDatos'
import { Card, PageHeader, Badge, Concepto, cn } from '@/components/ui'
import { TABLAS, RELACIONES, ANCHO_CAJA, ALTO_ENCABEZADO, ALTO_FILA, altoCaja, filasVisibles } from '@/lib/modeloDatos'
import { fmt } from '@/lib/formato'

const ANCHO_SVG = 1020
const ALTO_SVG = 640

// Dónde ver los datos de cada tabla dentro de la web
const ENLACES = {
  grupo: '/catalogo', alumno: '/alumnos', examen: '/catalogo', alumno_examen: '/evaluaciones',
  practica: '/catalogo', alumno_practica: '/evaluaciones?tab=practicas', profesor: '/catalogo',
  profesor_practica: '/catalogo', auditoria_notas: '/evaluaciones',
}

// Rectángulo de cada tabla en el dibujo
const caja = (id) => {
  const t = TABLAS[id]
  return { x: t.pos.x, y: t.pos.y, w: ANCHO_CAJA, h: altoCaja(t) }
}

// Línea en ángulo recto entre dos tablas + posición de las etiquetas "1" y "N"
function conector(rel) {
  const p = caja(rel.de)
  const h = caja(rel.a)
  const separadasEnX = p.x + p.w < h.x || h.x + h.w < p.x
  if (separadasEnX) {
    const pIzq = p.x < h.x
    const x1 = pIzq ? p.x + p.w : p.x
    const x2 = pIzq ? h.x : h.x + h.w
    const y1 = p.y + p.h / 2
    const y2 = h.y + h.h / 2
    // las líneas de trigger usan otro "carril" vertical para no encimarse
    const xm = rel.trigger ? 355 : (x1 + x2) / 2
    const dx = pIzq ? 1 : -1
    return {
      d: `M${x1},${y1} H${xm} V${y2} H${x2}`,
      uno: { x: x1 + dx * 10, y: y1 - 6, anchor: pIzq ? 'start' : 'end' },
      muchos: { x: x2 - dx * 10, y: y2 - 6, anchor: pIzq ? 'end' : 'start' },
    }
  }
  const arriba = p.y < h.y
  const x = p.x + p.w / 2
  const y1 = arriba ? p.y + p.h : p.y
  const y2 = arriba ? h.y : h.y + h.h
  return {
    d: `M${x},${y1} V${y2}`,
    uno: { x: x + 8, y: y1 + (arriba ? 16 : -6), anchor: 'start' },
    muchos: { x: x + 8, y: y2 + (arriba ? -6 : 16), anchor: 'start' },
  }
}

function Diagrama({ elegida, onElegir, conteos }) {
  const relacionadas = useMemo(() => {
    if (!elegida) return null
    const s = new Set([elegida])
    RELACIONES.forEach((r) => {
      if (r.de === elegida) s.add(r.a)
      if (r.a === elegida) s.add(r.de)
    })
    return s
  }, [elegida])

  return (
    <svg
      viewBox={`0 0 ${ANCHO_SVG} ${ALTO_SVG}`}
      className="h-auto w-full min-w-[680px] select-none md:min-w-0"
      role="group"
      aria-label="Diagrama entidad-relación del modelo Gestión de Exámenes"
    >
      {/* ---- Relaciones (debajo de las cajas) ---- */}
      {RELACIONES.map((r) => {
        const c = conector(r)
        const activa = elegida && (r.de === elegida || r.a === elegida)
        const apagada = elegida && !activa
        return (
          <g key={`${r.de}-${r.a}`} opacity={apagada ? 0.15 : 1} style={{ transition: 'opacity .25s' }}>
            <path
              d={c.d}
              fill="none"
              stroke={r.trigger ? 'var(--color-aviso)' : activa ? 'var(--color-acento)' : 'var(--color-tenue)'}
              strokeWidth={activa ? 2.5 : 1.5}
              strokeDasharray={r.trigger ? '6 5' : undefined}
              strokeLinejoin="round"
            >
              <title>{r.texto}</title>
            </path>
            {!r.trigger && (
              <>
                <text x={c.uno.x} y={c.uno.y} textAnchor={c.uno.anchor} fontSize="13" fontWeight="700" fill="var(--color-acento-2)">1</text>
                <text x={c.muchos.x} y={c.muchos.y} textAnchor={c.muchos.anchor} fontSize="13" fontWeight="700" fill="var(--color-acento-2)">N</text>
              </>
            )}
          </g>
        )
      })}

      {/* ---- Tablas ---- */}
      {Object.entries(TABLAS).map(([id, t]) => {
        const { x, y, w, h } = caja(id)
        const { visibles, ocultas } = filasVisibles(t)
        const activa = elegida === id
        const apagada = relacionadas && !relacionadas.has(id)
        const n = conteos?.[id]
        return (
          <g
            key={id}
            role="button"
            tabIndex={0}
            aria-pressed={activa}
            aria-label={`Tabla ${t.titulo}: ${t.descripcion}`}
            onClick={() => onElegir(activa ? null : id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onElegir(activa ? null : id))}
            className="cursor-pointer outline-none [&:focus-visible>rect:first-child]:stroke-[var(--color-acento)]"
            opacity={apagada ? 0.3 : 1}
            style={{ transition: 'opacity .25s' }}
          >
            {/* sombra de selección */}
            {activa && <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} rx="14" fill="var(--color-acento)" opacity="0.18" />}
            <rect x={x} y={y} width={w} height={h} rx="10" fill="var(--color-panel)" stroke={activa ? 'var(--color-acento)' : 'var(--color-borde)'} strokeWidth={activa ? 2 : 1.2} />
            {/* encabezado */}
            <path d={`M${x},${y + 10} a10,10 0 0 1 10,-10 h${w - 20} a10,10 0 0 1 10,10 v${ALTO_ENCABEZADO - 10} h-${w} z`} fill={t.tipo.startsWith('relación') ? 'var(--color-acento-2)' : 'var(--color-acento)'} opacity={activa ? 0.35 : 0.2} />
            <text x={x + 12} y={y + 22} fontSize="14" fontWeight="700" fill="var(--color-texto)">{t.titulo}</text>
            <text x={x + w - 12} y={y + 22} fontSize="11" textAnchor="end" fill="var(--color-tenue)">
              {n == null ? (t.extra ? '★ nueva' : '') : `${fmt(n)} filas`}
            </text>
            {/* columnas */}
            {visibles.map((c, i) => {
              const cy = y + ALTO_ENCABEZADO + i * ALTO_FILA + 15
              return (
                <g key={c.n}>
                  {c.pk && <text x={x + 10} y={cy} fontSize="11" fill="var(--color-aviso)">🔑</text>}
                  {!c.pk && c.fk && <text x={x + 11} y={cy} fontSize="11" fill="var(--color-acento-2)">↗</text>}
                  <text x={x + 28} y={cy} fontSize="12" fontWeight={c.pk ? 700 : 400} fill="var(--color-texto)" textDecoration={c.pk ? 'underline' : undefined}>{c.n}</text>
                  {c.pk && c.fk && <text x={x + 28 + c.n.length * 7 + 6} y={cy} fontSize="10" fill="var(--color-acento-2)">FK</text>}
                  <text x={x + w - 12} y={cy} fontSize="10.5" textAnchor="end" fill="var(--color-tenue)" fontFamily="ui-monospace, monospace">{c.t}</text>
                </g>
              )
            })}
            {ocultas > 0 && (
              <text x={x + 28} y={y + ALTO_ENCABEZADO + visibles.length * ALTO_FILA + 15} fontSize="11" fontStyle="italic" fill="var(--color-tenue)">
                + {ocultas} columnas más…
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function Detalle({ id, conteos, onElegir }) {
  if (!id) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-4 py-10 text-center text-sm text-tenue">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-acento/15 text-acento-suave"><MousePointerClick size={22} /></span>
        <p>Toca una tabla del diagrama para ver sus columnas, claves, reglas y cuántos registros tiene ahora.</p>
      </div>
    )
  }
  const t = TABLAS[id]
  const n = conteos?.[id]
  const rels = RELACIONES.filter((r) => r.de === id || r.a === id)
  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:gap-8 2xl:grid-cols-1 2xl:gap-5">
      <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{t.titulo}</h2>
          <Badge tono={t.tipo.startsWith('relación') ? 'neutro' : 'acento'}>{t.tipo}</Badge>
          {t.extra && <Badge tono="aviso"><Sparkles size={11} /> agregada por nosotros</Badge>}
        </div>
        <p className="mt-1 text-sm text-tenue">{t.descripcion}</p>
        <p className="mt-2 text-sm">
          {n == null ? (
            <span className="text-tenue">Cantidad de registros: visible solo para docentes con sesión.</span>
          ) : (
            <><span className="num text-xl font-semibold">{fmt(n)}</span> <span className="text-tenue">registros en este momento</span></>
          )}
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-tenue">Columnas</h3>
        <ul className="divide-y divide-borde overflow-hidden rounded-xl border border-borde">
          {t.columnas.map((c) => (
            <li key={c.n} className="px-3 py-2 text-sm">
              <div className="flex items-center gap-2">
                <span className={cn('font-mono', c.pk && 'font-semibold underline')}>{c.n}</span>
                {c.pk && <Badge tono="aviso"><KeyRound size={10} /> PK</Badge>}
                {c.fk && (
                  <button onClick={() => onElegir(c.fk)} className="cursor-pointer">
                    <Badge tono="acento"><Link2 size={10} /> FK → {TABLAS[c.fk].titulo}</Badge>
                  </button>
                )}
                {c.unico && <Badge>UNIQUE</Badge>}
                <span className="ml-auto font-mono text-[11px] text-tenue">{c.t}{c.nulo ? '' : ' · NOT NULL'}</span>
              </div>
              {c.nota && <p className="mt-0.5 text-xs text-tenue">{c.nota}</p>}
            </li>
          ))}
        </ul>
      </div>

      </div>
      <div className="space-y-5">
      {rels.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-tenue">Relaciones</h3>
          <ul className="space-y-1.5">
            {rels.map((r) => {
              const otra = r.de === id ? r.a : r.de
              return (
                <li key={`${r.de}-${r.a}`}>
                  <button onClick={() => onElegir(otra)} className="flex w-full items-center gap-2 rounded-lg bg-panel-2 px-3 py-2 text-left text-sm transition hover:bg-sutil cursor-pointer">
                    {r.trigger ? <Zap size={14} className="shrink-0 text-aviso" aria-hidden /> : <span className="num shrink-0 text-xs font-bold text-acento-2">{r.de === id ? '1 → N' : 'N → 1'}</span>}
                    <span className="min-w-0 flex-1">{r.texto}{r.por && <span className="text-tenue"> · por <code>{r.por}</code></span>}</span>
                    <ArrowRight size={14} className="shrink-0 text-tenue" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {t.reglas.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-tenue">Reglas que protege la base</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {t.reglas.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      )}

      {t.vistas.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-tenue">La usan las vistas</h3>
          <div className="flex flex-wrap gap-1.5">
            {t.vistas.map((v) => <Badge key={v}><Eye size={10} /> {v}</Badge>)}
          </div>
        </div>
      )}

      <Link to={ENLACES[id]} className="inline-flex items-center gap-1.5 text-sm font-medium text-acento-suave hover:underline">
        <Table2 size={14} /> Ver estos datos en la web <ArrowRight size={14} />
      </Link>
      </div>
    </div>
  )
}

const RESUMEN = [
  { valor: 9, texto: 'tablas' },
  { valor: 7, texto: 'claves foráneas' },
  { valor: 12, texto: 'vistas' },
  { valor: 9, texto: 'funciones' },
  { valor: 6, texto: 'triggers' },
]

export default function Modelo() {
  const [elegida, setElegida] = useState('alumno')
  const conteos = useDatos(() => api.getConteos())

  return (
    <>
      <PageHeader
        titulo="Modelo de datos"
        descripcion="La estructura que diseñamos en PostgreSQL: qué tablas hay, cómo se relacionan y qué reglas cuida la base de datos por sí sola."
      />

      <div className="mb-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
        {RESUMEN.map((r) => (
          <div key={r.texto} className="rounded-2xl border border-borde bg-panel/80 px-4 py-3">
            <p className="num text-2xl font-semibold">{r.valor}</p>
            <p className="text-xs text-tenue">{r.texto}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 2xl:grid-cols-[1fr_400px]">
        <Card
          className="min-w-0"
          titulo="Diagrama entidad-relación"
          subtitulo={<span className="inline-flex items-center gap-1"><MousePointerClick size={12} aria-hidden /> Toca una tabla para ver su detalle y resaltar sus relaciones</span>}
        >
          <div className="-mx-2 overflow-x-auto px-2 pb-1">
            <Diagrama elegida={elegida} onElegir={setElegida} conteos={conteos.datos} />
          </div>
          {/* Leyenda */}
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-borde pt-3 text-xs text-tenue">
            <span>🔑 Clave primaria (PK)</span>
            <span><span className="text-acento-2">↗</span> Clave foránea (FK)</span>
            <span className="inline-flex items-center gap-1.5"><svg width="28" height="8" aria-hidden><path d="M0,4 H28" stroke="var(--color-tenue)" strokeWidth="1.5" /></svg> <b className="text-acento-2">1</b> a <b className="text-acento-2">N</b> (uno a muchos)</span>
            <span className="inline-flex items-center gap-1.5"><svg width="28" height="8" aria-hidden><path d="M0,4 H28" stroke="var(--color-aviso)" strokeWidth="1.5" strokeDasharray="6 5" /></svg> Registro automático (trigger)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-acento-2/30" /> Tabla intermedia (N:M)</span>
          </div>
          {/* Selector accesible / para celular */}
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Elegir tabla">
            {Object.entries(TABLAS).map(([id, t]) => (
              <button
                key={id}
                aria-pressed={elegida === id}
                onClick={() => setElegida(elegida === id ? null : id)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer',
                  elegida === id ? 'border-acento bg-acento/15 text-acento-suave' : 'border-borde text-tenue hover:text-texto',
                )}
              >
                {t.titulo}
              </button>
            ))}
          </div>
        </Card>

        <Card className="2xl:sticky 2xl:top-4 2xl:max-h-[calc(100vh-2rem)] 2xl:overflow-y-auto">
          <Detalle id={elegida} conteos={conteos.datos} onElegir={setElegida} />
        </Card>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <Concepto titulo="Cardinalidad (1 a N)">
          cuántos registros de una tabla se pueden relacionar con uno de otra. «Un grupo tiene <b>muchos</b> alumnos, pero cada alumno está en <b>un</b> grupo» es una relación 1:N, y se implementa con una clave foránea en el lado N (<code>alumno.id_grupo</code>).
        </Concepto>
        <Concepto titulo="Tabla intermedia (N:M)">
          un alumno rinde muchos exámenes y un examen lo rinden muchos alumnos. Esa relación de <b>muchos a muchos</b> se resuelve con una tabla intermedia (<code>alumno_examen</code>) cuya clave primaria combina las dos claves foráneas, y que además guarda el dato de la relación: la nota.
        </Concepto>
      </div>
    </>
  )
}
