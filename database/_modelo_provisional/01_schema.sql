-- =====================================================================
--  PROYECTO INTEGRADOR: Plataforma de notas (Web + BD + Estadística)
--  01_schema.sql  ·  Tablas, claves y restricciones
--  Motor: PostgreSQL 15+ (compatible con Supabase)
--  MODELO PROVISIONAL: se reemplaza cuando llegue el enunciado oficial
-- =====================================================================

DROP TABLE IF EXISTS auditoria_notas CASCADE;
DROP TABLE IF EXISTS notas           CASCADE;
DROP TABLE IF EXISTS materias        CASCADE;
DROP TABLE IF EXISTS estudiantes     CASCADE;
DROP TABLE IF EXISTS carreras        CASCADE;

-- ---------------------------------------------------------------------
-- CARRERAS: catálogo de carreras (permite comparar rendimiento por carrera)
-- ---------------------------------------------------------------------
CREATE TABLE carreras (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(80) NOT NULL UNIQUE
);

-- ---------------------------------------------------------------------
-- ESTUDIANTES
-- ---------------------------------------------------------------------
CREATE TABLE estudiantes (
    id              SERIAL PRIMARY KEY,
    codigo          VARCHAR(12)  NOT NULL UNIQUE,          -- ej. EST-0001
    nombre          VARCHAR(60)  NOT NULL,
    apellido        VARCHAR(60)  NOT NULL,
    carrera_id      INT          NOT NULL REFERENCES carreras(id) ON UPDATE CASCADE,
    semestre        SMALLINT     NOT NULL CHECK (semestre BETWEEN 1 AND 10),
    fecha_registro  DATE         NOT NULL DEFAULT CURRENT_DATE
);

-- ---------------------------------------------------------------------
-- MATERIAS
-- ---------------------------------------------------------------------
CREATE TABLE materias (
    id        SERIAL PRIMARY KEY,
    nombre    VARCHAR(80) NOT NULL UNIQUE,
    docente   VARCHAR(100) NOT NULL,
    creditos  SMALLINT    NOT NULL CHECK (creditos BETWEEN 1 AND 10)
);

-- ---------------------------------------------------------------------
-- NOTAS: tabla puente (un estudiante cursa muchas materias y viceversa)
--   * Todas las notas van de 0 a 100 y la aprobación es con 51.
--   * nota_final y estado se CALCULAN solos (columnas generadas).
-- ---------------------------------------------------------------------
CREATE TABLE notas (
    id              SERIAL PRIMARY KEY,
    estudiante_id   INT          NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
    materia_id      INT          NOT NULL REFERENCES materias(id)    ON DELETE CASCADE,
    periodo         VARCHAR(10)  NOT NULL DEFAULT '2026-II',
    parcial1        NUMERIC(5,2) NOT NULL CHECK (parcial1       BETWEEN 0 AND 100),
    parcial2        NUMERIC(5,2) NOT NULL CHECK (parcial2       BETWEEN 0 AND 100),
    examen_final    NUMERIC(5,2) NOT NULL CHECK (examen_final   BETWEEN 0 AND 100),
    asistencia_pct  NUMERIC(5,2) NOT NULL CHECK (asistencia_pct BETWEEN 0 AND 100),
    horas_estudio   NUMERIC(4,1) NOT NULL CHECK (horas_estudio  BETWEEN 0 AND 60), -- horas por semana

    -- Ponderación: 30% parcial 1 + 30% parcial 2 + 40% examen final
    nota_final NUMERIC(5,2) GENERATED ALWAYS AS
        (ROUND(parcial1 * 0.30 + parcial2 * 0.30 + examen_final * 0.40, 2)) STORED,

    estado VARCHAR(10) GENERATED ALWAYS AS
        (CASE WHEN parcial1 * 0.30 + parcial2 * 0.30 + examen_final * 0.40 >= 51
              THEN 'Aprobado' ELSE 'Reprobado' END) STORED,

    actualizado_en  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    -- Un estudiante no puede tener dos notas en la misma materia y periodo
    CONSTRAINT uq_nota UNIQUE (estudiante_id, materia_id, periodo)
);

-- ---------------------------------------------------------------------
-- AUDITORÍA: la llena un trigger (ver 04_triggers.sql)
-- ---------------------------------------------------------------------
CREATE TABLE auditoria_notas (
    id                 BIGSERIAL PRIMARY KEY,
    nota_id            INT         NOT NULL,
    operacion          VARCHAR(6)  NOT NULL CHECK (operacion IN ('INSERT','UPDATE','DELETE')),
    valores_anteriores JSONB,
    valores_nuevos     JSONB,
    usuario            TEXT        NOT NULL DEFAULT CURRENT_USER,
    fecha              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- ÍNDICES: aceleran los JOIN y filtros más usados por la web
-- ---------------------------------------------------------------------
CREATE INDEX idx_estudiantes_carrera ON estudiantes(carrera_id);
CREATE INDEX idx_notas_estudiante    ON notas(estudiante_id);
CREATE INDEX idx_notas_materia       ON notas(materia_id);
CREATE INDEX idx_notas_periodo       ON notas(periodo);
CREATE INDEX idx_auditoria_fecha     ON auditoria_notas(fecha DESC);
