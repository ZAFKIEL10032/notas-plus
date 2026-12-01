-- =====================================================================
--  PROYECTO INTEGRADOR: Gestión de Exámenes (Web + BD + Estadística)
--  01_schema.sql · Tablas, claves y restricciones
--  Motor: PostgreSQL 15+ (Supabase)
--
--  Basado en la estructura del grupo (_estructura_original_del_grupo.sql)
--  con estas correcciones:
--   1. Sin "create database / use" (en PostgreSQL/Supabase la base ya existe).
--   2. Nombres en minúsculas y sin ñ (fecha_diseño → fecha_diseno): así no
--      hay sorpresas al consultarlos desde JavaScript.
--   3. Grupo.Cantidad_Alumnos → "cupo". La cantidad real se CALCULA en la
--      vista v_grupos y un trigger impide superar el cupo (dato derivado).
--   4. grado_dificultad NOT NULL (antes una práctica podía quedar sin dificultad).
--   5. Reglas de borrado explícitas (ON DELETE) y validación del teléfono.
--   6. Columna actualizado_en en las notas + tabla de auditoría.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Limpieza del MODELO PROVISIONAL (estudiantes/materias/notas), si existe.
-- Sus funciones tienen el mismo nombre que las nuevas pero otros parámetros;
-- si quedaran las dos versiones, Supabase no sabría cuál llamar.
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS notas, estudiantes, materias, carreras CASCADE;
DROP FUNCTION IF EXISTS fn_regresion(TEXT, INT), fn_predecir(NUMERIC, TEXT, INT), fn_boxplot(INT),
                        fn_histograma(INT, INT), fn_histograma(INT, INT, INT), fn_ficha_estudiante(INT),
                        fn_kpis(INT, INT), fn_resumen_materia(INT), fn_resumen_carrera(INT) CASCADE;

DROP TABLE IF EXISTS auditoria_notas, profesor_practica, profesor, alumno_practica,
                     practica, alumno_examen, examen, alumno, grupo CASCADE;

-- ---------------------------------------------------------------------
-- GRUPO (paralelo) · cupo = máximo de alumnos que admite
-- ---------------------------------------------------------------------
CREATE TABLE grupo (
    id_grupo  VARCHAR(3) PRIMARY KEY,
    paralelo  CHAR(1)    NOT NULL UNIQUE CHECK (paralelo ~ '^[A-Z]$'),
    cupo      INT        NOT NULL DEFAULT 40 CHECK (cupo > 0)
);

-- ---------------------------------------------------------------------
-- ALUMNO
-- ---------------------------------------------------------------------
CREATE TABLE alumno (
    matricula  VARCHAR(12) PRIMARY KEY,
    nombre     VARCHAR(70) NOT NULL,
    ci         VARCHAR(10) NOT NULL UNIQUE CHECK (ci ~ '^[0-9]{5,10}$'),
    id_grupo   VARCHAR(3)  NOT NULL REFERENCES grupo(id_grupo)
                           ON UPDATE CASCADE ON DELETE RESTRICT   -- no se borra un grupo con alumnos
);

-- ---------------------------------------------------------------------
-- EXAMEN
-- ---------------------------------------------------------------------
CREATE TABLE examen (
    nro_examen     VARCHAR(3) PRIMARY KEY,
    nro_preguntas  INT        NOT NULL,
    fecha          DATE       NOT NULL,
    CONSTRAINT numero_preguntas CHECK (nro_preguntas > 0)
);

-- ---------------------------------------------------------------------
-- ALUMNO_EXAMEN: nota de cada alumno en cada examen
-- ---------------------------------------------------------------------
CREATE TABLE alumno_examen (
    matricula       VARCHAR(12)  NOT NULL REFERENCES alumno(matricula) ON UPDATE CASCADE ON DELETE CASCADE,
    nro_examen      VARCHAR(3)   NOT NULL REFERENCES examen(nro_examen) ON UPDATE CASCADE ON DELETE RESTRICT,
    nota            NUMERIC(5,2) NOT NULL,
    actualizado_en  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (matricula, nro_examen),
    CONSTRAINT nota_examen CHECK (nota >= 0 AND nota <= 100)
);

-- ---------------------------------------------------------------------
-- PRACTICA
-- ---------------------------------------------------------------------
CREATE TABLE practica (
    cod_practica      VARCHAR(3)   PRIMARY KEY,
    titulo            VARCHAR(100) NOT NULL,
    grado_dificultad  VARCHAR(20)  NOT NULL,
    modalidad         VARCHAR(10)  NOT NULL,
    CONSTRAINT modalidad_practica  CHECK (modalidad IN ('individual', 'grupal')),
    CONSTRAINT dificultad_practica CHECK (grado_dificultad IN ('facil', 'medio', 'dificil'))
);

-- ---------------------------------------------------------------------
-- ALUMNO_PRACTICA: la fecha es parte de la clave → un alumno puede
-- repetir una práctica en otra fecha (varios intentos)
-- ---------------------------------------------------------------------
CREATE TABLE alumno_practica (
    matricula       VARCHAR(12)  NOT NULL REFERENCES alumno(matricula) ON UPDATE CASCADE ON DELETE CASCADE,
    cod_practica    VARCHAR(3)   NOT NULL REFERENCES practica(cod_practica) ON UPDATE CASCADE ON DELETE RESTRICT,
    fecha           DATE         NOT NULL,
    nota            NUMERIC(5,2) NOT NULL,
    actualizado_en  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (matricula, cod_practica, fecha),
    CONSTRAINT nota_practica CHECK (nota >= 0 AND nota <= 100)
);

-- ---------------------------------------------------------------------
-- PROFESOR
-- ---------------------------------------------------------------------
CREATE TABLE profesor (
    dni       VARCHAR(10) PRIMARY KEY,
    nombre    VARCHAR(60) NOT NULL,
    telefono  VARCHAR(8)  NOT NULL CHECK (telefono ~ '^[0-9]{7,8}$')
);

-- ---------------------------------------------------------------------
-- PROFESOR_PRACTICA: qué profesor diseñó cada práctica
-- ---------------------------------------------------------------------
CREATE TABLE profesor_practica (
    dni           VARCHAR(10) NOT NULL REFERENCES profesor(dni) ON UPDATE CASCADE ON DELETE CASCADE,
    cod_practica  VARCHAR(3)  NOT NULL REFERENCES practica(cod_practica) ON UPDATE CASCADE ON DELETE CASCADE,
    fecha_diseno  DATE        NOT NULL,
    PRIMARY KEY (dni, cod_practica)
);

-- ---------------------------------------------------------------------
-- AUDITORÍA de cambios en las notas (la llenan los triggers de 04_triggers.sql)
-- ---------------------------------------------------------------------
CREATE TABLE auditoria_notas (
    id                 BIGSERIAL   PRIMARY KEY,
    tabla              VARCHAR(20) NOT NULL CHECK (tabla IN ('alumno_examen', 'alumno_practica')),
    matricula          VARCHAR(12) NOT NULL,
    evaluacion         VARCHAR(3)  NOT NULL,      -- nro_examen o cod_practica
    operacion          VARCHAR(6)  NOT NULL CHECK (operacion IN ('INSERT', 'UPDATE', 'DELETE')),
    nota_anterior      NUMERIC(5,2),
    nota_nueva         NUMERIC(5,2),
    valores_anteriores JSONB,
    valores_nuevos     JSONB,
    -- En Supabase guarda el correo del docente que hizo el cambio (viene en el token JWT);
    -- fuera de Supabase, el usuario de PostgreSQL.
    usuario            TEXT        NOT NULL DEFAULT COALESCE(
                           NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email',
                           CURRENT_USER),
    fecha              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- ÍNDICES para los JOIN y filtros más usados
-- (las claves primarias ya tienen índice propio)
-- ---------------------------------------------------------------------
CREATE INDEX idx_alumno_grupo            ON alumno(id_grupo);
CREATE INDEX idx_alumno_examen_examen    ON alumno_examen(nro_examen);
CREATE INDEX idx_alumno_practica_practica ON alumno_practica(cod_practica);
CREATE INDEX idx_profesor_practica_pract ON profesor_practica(cod_practica);
CREATE INDEX idx_auditoria_matricula     ON auditoria_notas(matricula);
CREATE INDEX idx_auditoria_fecha         ON auditoria_notas(fecha DESC);
