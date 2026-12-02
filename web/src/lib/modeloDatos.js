// =====================================================================
//  modeloDatos.js · Descripción del modelo "Gestión de Exámenes"
//  Es la misma estructura de database/01_schema.sql, escrita como datos
//  para dibujar el diagrama entidad-relación de la página "Modelo de datos".
// =====================================================================

// Cada columna: n = nombre, t = tipo, pk / fk / unico / nulo, nota = regla en palabras
export const TABLAS = {
  grupo: {
    titulo: 'Grupo',
    tipo: 'catálogo',
    descripcion: 'Cada paralelo del curso y cuántos alumnos admite como máximo.',
    pos: { x: 20, y: 20 },
    columnas: [
      { n: 'id_grupo', t: 'VARCHAR(3)', pk: true },
      { n: 'paralelo', t: 'CHAR(1)', unico: true, nota: 'Una sola letra mayúscula (CHECK) y no se repite (UNIQUE)' },
      { n: 'cupo', t: 'INT', nota: 'Mayor que 0; por defecto 40' },
    ],
    reglas: [
      'La cantidad de alumnos NO se guarda: la vista v_grupos la cuenta (dato derivado).',
      'Trigger trg_grupo_cupo: el cupo no puede quedar por debajo de los alumnos ya inscritos.',
    ],
    vistas: ['v_grupos', 'v_resumen_alumno'],
  },
  alumno: {
    titulo: 'Alumno',
    tipo: 'entidad',
    descripcion: 'Los estudiantes inscritos; cada uno pertenece a un grupo.',
    pos: { x: 20, y: 200 },
    columnas: [
      { n: 'matricula', t: 'VARCHAR(12)', pk: true, nota: 'Formato MAT-000001' },
      { n: 'nombre', t: 'VARCHAR(70)' },
      { n: 'ci', t: 'VARCHAR(10)', unico: true, nota: 'Solo números, 5 a 10 dígitos; no se repite' },
      { n: 'id_grupo', t: 'VARCHAR(3)', fk: 'grupo', nota: 'ON DELETE RESTRICT: no se borra un grupo con alumnos' },
    ],
    reglas: ['Trigger trg_alumno_cupo: impide inscribir a un alumno en un grupo que ya está lleno.'],
    vistas: ['v_resumen_alumno', 'v_examen_detalle', 'v_practica_detalle'],
  },
  examen: {
    titulo: 'Examen',
    tipo: 'catálogo',
    descripcion: 'Los exámenes que se toman en el curso.',
    pos: { x: 740, y: 40 },
    columnas: [
      { n: 'nro_examen', t: 'VARCHAR(3)', pk: true, nota: 'E01, E02…' },
      { n: 'nro_preguntas', t: 'INT', nota: 'Mayor que 0 (CHECK numero_preguntas)' },
      { n: 'fecha', t: 'DATE' },
    ],
    reglas: [],
    vistas: ['v_resumen_examen', 'v_examen_detalle'],
  },
  alumno_examen: {
    titulo: 'Alumno_Examen',
    tipo: 'relación N:M',
    descripcion: 'La nota que sacó cada alumno en cada examen. Une Alumno con Examen.',
    pos: { x: 380, y: 30 },
    columnas: [
      { n: 'matricula', t: 'VARCHAR(12)', pk: true, fk: 'alumno', nota: 'ON DELETE CASCADE: si se borra el alumno, se borran sus notas' },
      { n: 'nro_examen', t: 'VARCHAR(3)', pk: true, fk: 'examen', nota: 'ON DELETE RESTRICT: no se borra un examen con notas' },
      { n: 'nota', t: 'NUMERIC(5,2)', nota: 'Entre 0 y 100 (CHECK nota_examen)' },
      { n: 'actualizado_en', t: 'TIMESTAMPTZ', nota: 'Lo actualiza un trigger en cada cambio' },
    ],
    reglas: [
      'Clave primaria compuesta (matricula, nro_examen): una sola nota por alumno y examen.',
      'Trigger trg_examen_auditoria: cada INSERT, UPDATE o DELETE queda registrado en auditoria_notas.',
    ],
    vistas: ['v_resumen_alumno', 'v_resumen_examen', 'v_examen_detalle'],
  },
  practica: {
    titulo: 'Practica',
    tipo: 'catálogo',
    descripcion: 'Las prácticas del curso, con su dificultad y modalidad.',
    pos: { x: 740, y: 270 },
    columnas: [
      { n: 'cod_practica', t: 'VARCHAR(3)', pk: true, nota: 'P01, P02…' },
      { n: 'titulo', t: 'VARCHAR(100)' },
      { n: 'grado_dificultad', t: 'VARCHAR(20)', nota: 'facil, medio o dificil (CHECK)' },
      { n: 'modalidad', t: 'VARCHAR(10)', nota: 'individual o grupal (CHECK)' },
    ],
    reglas: [],
    vistas: ['v_resumen_practica', 'v_resumen_dificultad_modalidad'],
  },
  alumno_practica: {
    titulo: 'Alumno_Practica',
    tipo: 'relación N:M',
    descripcion: 'Cada intento de un alumno en una práctica. Une Alumno con Practica.',
    pos: { x: 380, y: 250 },
    columnas: [
      { n: 'matricula', t: 'VARCHAR(12)', pk: true, fk: 'alumno', nota: 'ON DELETE CASCADE' },
      { n: 'cod_practica', t: 'VARCHAR(3)', pk: true, fk: 'practica', nota: 'ON DELETE RESTRICT' },
      { n: 'fecha', t: 'DATE', pk: true, nota: 'Forma parte de la clave: otra fecha = otro intento' },
      { n: 'nota', t: 'NUMERIC(5,2)', nota: 'Entre 0 y 100 (CHECK nota_practica)' },
      { n: 'actualizado_en', t: 'TIMESTAMPTZ' },
    ],
    reglas: [
      'La práctica se puede repetir: para la nota cuenta el MEJOR intento (vista v_mejor_practica).',
      'Trigger trg_practica_auditoria: los cambios quedan en auditoria_notas.',
    ],
    vistas: ['v_mejor_practica', 'v_practica_detalle'],
  },
  profesor: {
    titulo: 'Profesor',
    tipo: 'entidad',
    descripcion: 'Los docentes que diseñan las prácticas.',
    pos: { x: 380, y: 510 },
    columnas: [
      { n: 'dni', t: 'VARCHAR(10)', pk: true },
      { n: 'nombre', t: 'VARCHAR(60)' },
      { n: 'telefono', t: 'VARCHAR(8)', nota: '7 u 8 dígitos (CHECK)' },
    ],
    reglas: [],
    vistas: ['v_profesores'],
  },
  profesor_practica: {
    titulo: 'Profesor_Practica',
    tipo: 'relación N:M',
    descripcion: 'Qué profesor diseñó qué práctica (una práctica puede tener varios autores).',
    pos: { x: 740, y: 500 },
    columnas: [
      { n: 'dni', t: 'VARCHAR(10)', pk: true, fk: 'profesor', nota: 'ON DELETE CASCADE' },
      { n: 'cod_practica', t: 'VARCHAR(3)', pk: true, fk: 'practica', nota: 'ON DELETE CASCADE' },
      { n: 'fecha_diseno', t: 'DATE' },
    ],
    reglas: ['Clave primaria (dni, cod_practica): el mismo profesor no se anota dos veces en la misma práctica.'],
    vistas: ['v_resumen_practica', 'v_profesores'],
  },
  auditoria_notas: {
    titulo: 'Auditoria_Notas',
    tipo: 'registro',
    descripcion: 'Historial automático de cada cambio de nota: qué cambió, quién y cuándo. Nadie la escribe a mano.',
    pos: { x: 20, y: 400 },
    extra: true, // no estaba en la estructura original del grupo
    columnas: [
      { n: 'id', t: 'BIGSERIAL', pk: true, nota: 'Número automático' },
      { n: 'tabla', t: 'VARCHAR(20)', nota: 'alumno_examen o alumno_practica' },
      { n: 'matricula', t: 'VARCHAR(12)' },
      { n: 'evaluacion', t: 'VARCHAR(3)', nota: 'Código del examen o de la práctica' },
      { n: 'operacion', t: 'VARCHAR(6)', nota: 'INSERT, UPDATE o DELETE' },
      { n: 'nota_anterior', t: 'NUMERIC(5,2)', nulo: true },
      { n: 'nota_nueva', t: 'NUMERIC(5,2)', nulo: true },
      { n: 'valores_anteriores', t: 'JSONB', nulo: true, oculta: true },
      { n: 'valores_nuevos', t: 'JSONB', nulo: true, oculta: true },
      { n: 'usuario', t: 'TEXT', nota: 'Correo del docente que hizo el cambio', oculta: true },
      { n: 'fecha', t: 'TIMESTAMPTZ', oculta: true },
    ],
    reglas: [
      'No tiene claves foráneas a propósito: el historial se conserva aunque se borre al alumno.',
      'Solo los docentes con sesión pueden leerla (política RLS).',
    ],
    vistas: [],
  },
}

// Relaciones: desde la tabla "1" hacia la tabla "N"
export const RELACIONES = [
  { de: 'grupo', a: 'alumno', por: 'id_grupo', texto: 'Un grupo tiene muchos alumnos' },
  { de: 'alumno', a: 'alumno_examen', por: 'matricula', texto: 'Un alumno tiene notas en muchos exámenes' },
  { de: 'examen', a: 'alumno_examen', por: 'nro_examen', texto: 'Un examen tiene las notas de muchos alumnos' },
  { de: 'alumno', a: 'alumno_practica', por: 'matricula', texto: 'Un alumno hace muchos intentos de prácticas' },
  { de: 'practica', a: 'alumno_practica', por: 'cod_practica', texto: 'Una práctica la intentan muchos alumnos' },
  { de: 'practica', a: 'profesor_practica', por: 'cod_practica', texto: 'Una práctica puede tener varios autores' },
  { de: 'profesor', a: 'profesor_practica', por: 'dni', texto: 'Un profesor diseña muchas prácticas' },
  { de: 'alumno_examen', a: 'auditoria_notas', trigger: true, texto: 'Cada cambio de nota de examen se registra (trigger)' },
  { de: 'alumno_practica', a: 'auditoria_notas', trigger: true, texto: 'Cada cambio de nota de práctica se registra (trigger)' },
]

// Medidas del dibujo (unidades del viewBox del SVG)
export const ANCHO_CAJA = 260
export const ALTO_ENCABEZADO = 34
export const ALTO_FILA = 22
export const filasVisibles = (t) => {
  const visibles = t.columnas.filter((c) => !c.oculta)
  return { visibles, ocultas: t.columnas.length - visibles.length }
}
export const altoCaja = (t) => {
  const { visibles, ocultas } = filasVisibles(t)
  return ALTO_ENCABEZADO + (visibles.length + (ocultas ? 1 : 0)) * ALTO_FILA + 8
}
