-- INSTALACIÓN COMPLETA (pegar en el SQL Editor de Supabase o ejecutar con psql)
-- Generado a partir de 01..06. Para PostgreSQL local, borra la última sección (06).

-- >>>>>>>>>>>>>>>> 01_schema.sql <<<<<<<<<<<<<<<<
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

-- >>>>>>>>>>>>>>>> 02_views.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  02_views.sql  ·  Vistas: consultas guardadas que la web lee como tablas
--  security_invoker = true → respetan los permisos de quien consulta (Supabase)
-- =====================================================================

-- Se borran primero para poder volver a ejecutar este archivo sin errores
DROP VIEW IF EXISTS v_correlaciones, v_frecuencias, v_resumen_carrera,
                    v_resumen_materia, v_kpis_generales, v_notas_detalle CASCADE;

-- ---------------------------------------------------------------------
-- 1) Detalle completo de cada nota (JOIN de las 4 tablas)
--    Uso en la web: páginas Estudiantes y Notas
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_notas_detalle WITH (security_invoker = true) AS
SELECT  n.id                AS nota_id,
        e.id                AS estudiante_id,
        e.codigo,
        e.nombre || ' ' || e.apellido AS estudiante,
        c.nombre            AS carrera,
        e.semestre,
        m.id                AS materia_id,
        m.nombre            AS materia,
        m.docente,
        n.periodo,
        n.parcial1, n.parcial2, n.examen_final,
        n.nota_final, n.estado,
        n.asistencia_pct, n.horas_estudio,
        n.actualizado_en
FROM notas n
JOIN estudiantes e ON e.id = n.estudiante_id
JOIN carreras    c ON c.id = e.carrera_id
JOIN materias    m ON m.id = n.materia_id;

-- ---------------------------------------------------------------------
-- 2) KPIs generales (una sola fila)
--    Uso en la web: tarjetas del Dashboard
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_kpis_generales WITH (security_invoker = true) AS
SELECT  (SELECT COUNT(*) FROM estudiantes)                          AS total_estudiantes,
        (SELECT COUNT(*) FROM materias)                             AS total_materias,
        COUNT(*)                                                    AS total_registros,
        ROUND(AVG(nota_final), 2)                                   AS promedio_general,
        ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY nota_final)::NUMERIC, 2) AS mediana,
        ROUND(STDDEV_SAMP(nota_final), 2)                           AS desviacion_estandar,
        ROUND(100.0 * COUNT(*) FILTER (WHERE estado = 'Aprobado') / NULLIF(COUNT(*), 0), 1) AS pct_aprobados,
        MIN(nota_final)                                             AS nota_minima,
        MAX(nota_final)                                             AS nota_maxima,
        ROUND(AVG(asistencia_pct), 1)                               AS asistencia_promedio
FROM notas;

-- ---------------------------------------------------------------------
-- 3) Estadística descriptiva por materia
--    Uso en la web: página Análisis + diagrama de caja comparativo
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_resumen_materia WITH (security_invoker = true) AS
SELECT  m.id                                    AS materia_id,
        m.nombre                                AS materia,
        m.docente,
        COUNT(n.id)                             AS n,
        ROUND(AVG(n.nota_final), 2)             AS media,
        ROUND(PERCENTILE_CONT(0.5)  WITHIN GROUP (ORDER BY n.nota_final)::NUMERIC, 2) AS mediana,
        MODE() WITHIN GROUP (ORDER BY ROUND(n.nota_final))                            AS moda,
        ROUND(STDDEV_SAMP(n.nota_final), 2)     AS desviacion,
        ROUND(VAR_SAMP(n.nota_final), 2)        AS varianza,
        ROUND(100 * STDDEV_SAMP(n.nota_final) / NULLIF(AVG(n.nota_final), 0), 1)    AS coef_variacion_pct,
        MIN(n.nota_final)                       AS minimo,
        ROUND(PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY n.nota_final)::NUMERIC, 2) AS q1,
        ROUND(PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY n.nota_final)::NUMERIC, 2) AS q3,
        MAX(n.nota_final)                       AS maximo,
        MAX(n.nota_final) - MIN(n.nota_final)   AS rango,
        ROUND(100.0 * COUNT(*) FILTER (WHERE n.estado = 'Aprobado') / NULLIF(COUNT(n.id), 0), 1) AS pct_aprobados
FROM materias m
LEFT JOIN notas n ON n.materia_id = m.id
GROUP BY m.id, m.nombre, m.docente;

-- ---------------------------------------------------------------------
-- 4) Resumen por carrera
--    Uso en la web: gráfico de barras comparativo del Dashboard
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_resumen_carrera WITH (security_invoker = true) AS
SELECT  c.id                                AS carrera_id,
        c.nombre                            AS carrera,
        COUNT(DISTINCT e.id)                AS estudiantes,
        COUNT(n.id)                         AS registros,
        ROUND(AVG(n.nota_final), 2)         AS media,
        ROUND(STDDEV_SAMP(n.nota_final), 2) AS desviacion,
        ROUND(100.0 * COUNT(*) FILTER (WHERE n.estado = 'Aprobado') / NULLIF(COUNT(n.id), 0), 1) AS pct_aprobados
FROM carreras c
LEFT JOIN estudiantes e ON e.carrera_id = c.id
LEFT JOIN notas       n ON n.estudiante_id = e.id
GROUP BY c.id, c.nombre;

-- ---------------------------------------------------------------------
-- 5) Tabla de frecuencias de la nota final (10 intervalos de 10 puntos)
--    fi = frecuencia absoluta, hi = relativa, Fi / Hi = acumuladas
--    Uso en la web: histograma + tabla de frecuencias
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_frecuencias WITH (security_invoker = true) AS
WITH clases AS (
    SELECT g AS clase,
           (g - 1) * 10 AS li,          -- límite inferior
           g * 10       AS ls           -- límite superior
    FROM generate_series(1, 10) AS g
),
conteo AS (
    -- LEAST(...,10) hace que la nota 100 caiga en el último intervalo [90, 100]
    SELECT LEAST(WIDTH_BUCKET(nota_final, 0, 100, 10), 10) AS clase, COUNT(*) AS fi
    FROM notas
    GROUP BY 1
)
SELECT  cl.clase,
        '[' || cl.li || ', ' || cl.ls || CASE WHEN cl.clase = 10 THEN ']' ELSE ')' END AS intervalo,
        ((cl.li + cl.ls) / 2.0)::NUMERIC(5,1)                                   AS marca_clase,
        COALESCE(co.fi, 0)                                                      AS fi,
        ROUND(COALESCE(co.fi, 0)::NUMERIC / SUM(COALESCE(co.fi, 0)) OVER (), 4) AS hi,
        SUM(COALESCE(co.fi, 0)) OVER (ORDER BY cl.clase)                        AS "Fi",
        ROUND(SUM(COALESCE(co.fi, 0)) OVER (ORDER BY cl.clase)::NUMERIC
              / SUM(COALESCE(co.fi, 0)) OVER (), 4)                             AS "Hi"
FROM clases cl
LEFT JOIN conteo co USING (clase)
ORDER BY cl.clase;

-- ---------------------------------------------------------------------
-- 6) Matriz de correlación de Pearson entre las variables numéricas
--    Uso en la web: mapa de calor (heatmap)
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_correlaciones WITH (security_invoker = true) AS
SELECT x.variable_x, y.variable_y,
       ROUND(CORR(x.valor, y.valor)::NUMERIC, 4) AS r
FROM notas n
CROSS JOIN LATERAL (VALUES
    ('parcial1',       n.parcial1::FLOAT8),
    ('parcial2',       n.parcial2::FLOAT8),
    ('examen_final',   n.examen_final::FLOAT8),
    ('nota_final',     n.nota_final::FLOAT8),
    ('asistencia_pct', n.asistencia_pct::FLOAT8),
    ('horas_estudio',  n.horas_estudio::FLOAT8)
) AS x(variable_x, valor)
CROSS JOIN LATERAL (VALUES
    ('parcial1',       n.parcial1::FLOAT8),
    ('parcial2',       n.parcial2::FLOAT8),
    ('examen_final',   n.examen_final::FLOAT8),
    ('nota_final',     n.nota_final::FLOAT8),
    ('asistencia_pct', n.asistencia_pct::FLOAT8),
    ('horas_estudio',  n.horas_estudio::FLOAT8)
) AS y(variable_y, valor)
GROUP BY x.variable_x, y.variable_y;

-- >>>>>>>>>>>>>>>> 03_functions.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  03_functions.sql  ·  Funciones estadísticas
--  Desde la web se llaman así:  supabase.rpc('fn_regresion', { p_variable: 'asistencia_pct' })
--  En todas, p_materia_id = NULL significa "todas las materias"
-- =====================================================================

-- ---------------------------------------------------------------------
-- Función auxiliar: devuelve la variable X elegida para una fila de notas.
-- Variables permitidas: asistencia_pct, horas_estudio, parcial1, parcial2
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_valor_x(p_variable TEXT, n notas)
RETURNS FLOAT8
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE p_variable
               WHEN 'asistencia_pct' THEN n.asistencia_pct
               WHEN 'horas_estudio'  THEN n.horas_estudio
               WHEN 'parcial1'       THEN n.parcial1
               WHEN 'parcial2'       THEN n.parcial2
           END::FLOAT8;
$$;

-- ---------------------------------------------------------------------
-- 1) REGRESIÓN LINEAL SIMPLE:  nota_final = a + b · x
--    Devuelve n, pendiente (b), intercepto (a), r, R² y el error estándar
--    Uso en la web: página Predicción (recta + tarjeta de resultados)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_regresion(
    p_variable   TEXT DEFAULT 'asistencia_pct',
    p_materia_id INT  DEFAULT NULL
)
RETURNS TABLE (
    variable          TEXT,
    n                 BIGINT,
    pendiente         NUMERIC,
    intercepto        NUMERIC,
    r                 NUMERIC,
    r2                NUMERIC,
    error_estandar    NUMERIC,
    media_x           NUMERIC,
    media_y           NUMERIC
)
LANGUAGE plpgsql STABLE AS $$
BEGIN
    IF p_variable NOT IN ('asistencia_pct', 'horas_estudio', 'parcial1', 'parcial2') THEN
        RAISE EXCEPTION 'Variable no válida: %. Use asistencia_pct, horas_estudio, parcial1 o parcial2', p_variable;
    END IF;

    RETURN QUERY
    SELECT  p_variable,
            REGR_COUNT(y, x),
            ROUND(REGR_SLOPE(y, x)::NUMERIC, 4),
            ROUND(REGR_INTERCEPT(y, x)::NUMERIC, 4),
            ROUND(CORR(y, x)::NUMERIC, 4),
            ROUND(REGR_R2(y, x)::NUMERIC, 4),
            -- Error estándar de la estimación: raíz(SCE / (n - 2))
            ROUND(SQRT( (REGR_SYY(y, x) - REGR_SXY(y, x)^2 / NULLIF(REGR_SXX(y, x), 0))
                        / NULLIF(REGR_COUNT(y, x) - 2, 0) )::NUMERIC, 4),
            ROUND(REGR_AVGX(y, x)::NUMERIC, 2),
            ROUND(REGR_AVGY(y, x)::NUMERIC, 2)
    FROM (
        SELECT fn_valor_x(p_variable, t) AS x, t.nota_final::FLOAT8 AS y
        FROM notas t
        WHERE p_materia_id IS NULL OR t.materia_id = p_materia_id
    ) datos;
END;
$$;

-- ---------------------------------------------------------------------
-- 2) PREDICCIÓN: aplica la recta a un valor de x  →  ŷ = a + b·x
--    Se recorta al rango 0–100 porque una nota no puede salir de ahí
--    Uso en la web: deslizador "¿qué nota sacaría con X% de asistencia?"
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_predecir(
    p_x          NUMERIC,
    p_variable   TEXT DEFAULT 'asistencia_pct',
    p_materia_id INT  DEFAULT NULL
)
RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
    SELECT ROUND(GREATEST(0, LEAST(100, intercepto + pendiente * p_x)), 2)
    FROM fn_regresion(p_variable, p_materia_id);
$$;

-- ---------------------------------------------------------------------
-- 3) DIAGRAMA DE CAJA: cinco números + límites de Tukey + atípicos
--    Atípico = nota fuera de [Q1 - 1.5·RIC , Q3 + 1.5·RIC]
--    Uso en la web: boxplot de ECharts (necesita [min, Q1, mediana, Q3, max])
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_boxplot(p_materia_id INT DEFAULT NULL)
RETURNS TABLE (
    n             BIGINT,
    minimo        NUMERIC,
    q1            NUMERIC,
    mediana       NUMERIC,
    q3            NUMERIC,
    maximo        NUMERIC,
    ric           NUMERIC,
    limite_inf    NUMERIC,
    limite_sup    NUMERIC,
    bigote_inf    NUMERIC,
    bigote_sup    NUMERIC,
    atipicos      NUMERIC[]
)
LANGUAGE sql STABLE AS $$
    WITH datos AS (
        SELECT nota_final AS y
        FROM notas
        WHERE p_materia_id IS NULL OR materia_id = p_materia_id
    ),
    cuartiles AS (
        SELECT  COUNT(*)                                                         AS n,
                MIN(y)                                                           AS minimo,
                PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY y)::NUMERIC         AS q1,
                PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY y)::NUMERIC         AS mediana,
                PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY y)::NUMERIC         AS q3,
                MAX(y)                                                           AS maximo
        FROM datos
    ),
    limites AS (
        SELECT *, q3 - q1 AS ric,
                  q1 - 1.5 * (q3 - q1) AS li,
                  q3 + 1.5 * (q3 - q1) AS ls
        FROM cuartiles
    )
    SELECT  l.n, l.minimo, ROUND(l.q1, 2), ROUND(l.mediana, 2), ROUND(l.q3, 2), l.maximo,
            ROUND(l.ric, 2), ROUND(l.li, 2), ROUND(l.ls, 2),
            (SELECT MIN(y) FROM datos WHERE y >= l.li),     -- bigote = dato más extremo dentro de los límites
            (SELECT MAX(y) FROM datos WHERE y <= l.ls),
            (SELECT COALESCE(ARRAY_AGG(y ORDER BY y), '{}') FROM datos WHERE y < l.li OR y > l.ls)
    FROM limites l;
$$;

-- ---------------------------------------------------------------------
-- 4) HISTOGRAMA con ancho de intervalo configurable y filtro por materia
--    Uso en la web: histograma con selector de materia y de ancho
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_histograma(
    p_materia_id INT DEFAULT NULL,
    p_ancho      INT DEFAULT 10
)
RETURNS TABLE (intervalo TEXT, li INT, ls INT, fi BIGINT, hi NUMERIC)
LANGUAGE sql STABLE AS $$
    WITH clases AS (
        SELECT g * p_ancho AS li, LEAST((g + 1) * p_ancho, 100) AS ls
        FROM generate_series(0, CEIL(100.0 / p_ancho)::INT - 1) AS g
    ),
    datos AS (
        SELECT nota_final AS y FROM notas
        WHERE p_materia_id IS NULL OR materia_id = p_materia_id
    )
    SELECT  '[' || c.li || ', ' || c.ls || CASE WHEN c.ls = 100 THEN ']' ELSE ')' END,
            c.li, c.ls,
            COUNT(d.y),
            ROUND(COUNT(d.y)::NUMERIC / NULLIF((SELECT COUNT(*) FROM datos), 0), 4)
    FROM clases c
    LEFT JOIN datos d
           ON d.y >= c.li AND (d.y < c.ls OR (c.ls = 100 AND d.y <= 100))
    GROUP BY c.li, c.ls
    ORDER BY c.li;
$$;

-- ---------------------------------------------------------------------
-- 5) FICHA DE UN ESTUDIANTE: su promedio frente al de cada materia
--    Uso en la web: gráfico radar en la ficha del estudiante
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_ficha_estudiante(p_estudiante_id INT)
RETURNS TABLE (materia TEXT, nota_estudiante NUMERIC, promedio_materia NUMERIC, diferencia NUMERIC, estado TEXT)
LANGUAGE sql STABLE AS $$
    SELECT  m.nombre::TEXT,
            n.nota_final,
            rm.media,
            ROUND(n.nota_final - rm.media, 2),
            n.estado::TEXT
    FROM notas n
    JOIN materias m           ON m.id = n.materia_id
    JOIN v_resumen_materia rm ON rm.materia_id = n.materia_id
    WHERE n.estudiante_id = p_estudiante_id
    ORDER BY m.nombre;
$$;

-- >>>>>>>>>>>>>>>> 04_triggers.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  04_triggers.sql  ·  Automatizaciones dentro de la base
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Actualiza la fecha de modificación de una nota cada vez que cambia
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_marcar_actualizacion()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    NEW.actualizado_en := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notas_actualizado ON notas;
CREATE TRIGGER trg_notas_actualizado
BEFORE UPDATE ON notas
FOR EACH ROW
EXECUTE FUNCTION trg_fn_marcar_actualizacion();

-- ---------------------------------------------------------------------
-- 2) AUDITORÍA: guarda el antes y el después de cada cambio en notas
--    (INSERT, UPDATE y DELETE) en la tabla auditoria_notas, como JSON.
--    En la demo: cambiar una nota y mostrar el registro que quedó aquí.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_auditar_notas()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER            -- se ejecuta con permisos del dueño: el usuario web no escribe directo en auditoría
SET search_path = public AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO auditoria_notas (nota_id, operacion, valores_nuevos)
        VALUES (NEW.id, TG_OP, to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        -- Solo registra si de verdad cambió algún valor
        IF to_jsonb(OLD) - 'actualizado_en' IS DISTINCT FROM to_jsonb(NEW) - 'actualizado_en' THEN
            INSERT INTO auditoria_notas (nota_id, operacion, valores_anteriores, valores_nuevos)
            VALUES (NEW.id, TG_OP, to_jsonb(OLD), to_jsonb(NEW));
        END IF;
        RETURN NEW;
    ELSE -- DELETE
        INSERT INTO auditoria_notas (nota_id, operacion, valores_anteriores)
        VALUES (OLD.id, TG_OP, to_jsonb(OLD));
        RETURN OLD;
    END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_notas_auditoria ON notas;
CREATE TRIGGER trg_notas_auditoria
AFTER INSERT OR UPDATE OR DELETE ON notas
FOR EACH ROW
EXECUTE FUNCTION trg_fn_auditar_notas();

-- >>>>>>>>>>>>>>>> 05_seed.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  05_seed.sql  ·  Datos de prueba (ficticios)
--  Genera 5 carreras, 6 materias, 200 estudiantes y ~960 notas.
--  Los datos se simulan con una relación REAL entre asistencia, horas de
--  estudio y nota, para que la correlación y la regresión muestren algo.
--  setseed() hace que siempre salgan los mismos datos (reproducible).
-- =====================================================================

TRUNCATE auditoria_notas, notas, estudiantes, materias, carreras RESTART IDENTITY CASCADE;

SELECT setseed(0.42);

-- ---------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------
INSERT INTO carreras (nombre) VALUES
    ('Ingeniería de Sistemas'),
    ('Ingeniería Industrial'),
    ('Ingeniería Civil'),
    ('Ingeniería Mecatrónica'),
    ('Administración de Empresas');

INSERT INTO materias (nombre, docente, creditos) VALUES
    ('Cálculo I',        'Ing. Ramiro Céspedes', 5),
    ('Física I',         'Ing. Mariela Arteaga', 5),
    ('Programación I',   'Ing. Daniel Quiroga',  4),
    ('Estadística',      'Lic. Paola Gutiérrez', 4),
    ('Bases de Datos',   'Ing. Sergio Vaca',     4),
    ('Inglés Técnico',   'Lic. Andrea Méndez',   2);

-- ---------------------------------------------------------------------
-- Estudiantes: nombres y apellidos combinados al azar
-- ---------------------------------------------------------------------
INSERT INTO estudiantes (codigo, nombre, apellido, carrera_id, semestre, fecha_registro)
SELECT  'EST-' || LPAD(i::TEXT, 4, '0'),
        (ARRAY['Carlos','María','José','Ana','Luis','Valeria','Diego','Camila','Jorge','Daniela',
               'Andrés','Fernanda','Miguel','Gabriela','Ricardo','Natalia','Sebastián','Paola',
               'Mateo','Lucía','Rodrigo','Alejandra','Bruno','Sofía','Joaquín','Mariana'])
            [1 + FLOOR(random() * 26)::INT],
        (ARRAY['Rojas','Vargas','Mamani','Quispe','Gutiérrez','Flores','Choque','Fernández',
               'Suárez','Justiniano','Rivero','Mendoza','Aguilera','Salvatierra','Peña',
               'Arteaga','Vaca','Ortiz','Paz','Montaño','Gonzales','Céspedes'])
            [1 + FLOOR(random() * 22)::INT]
        || ' ' ||
        (ARRAY['Rojas','Vargas','Mamani','Quispe','Gutiérrez','Flores','Choque','Fernández',
               'Suárez','Justiniano','Rivero','Mendoza','Aguilera','Salvatierra','Peña',
               'Arteaga','Vaca','Ortiz','Paz','Montaño','Gonzales','Céspedes'])
            [1 + FLOOR(random() * 22)::INT],
        1 + FLOOR(random() * 5)::INT,
        1 + FLOOR(random() * 8)::INT,
        DATE '2023-02-01' + FLOOR(random() * 1000)::INT
FROM generate_series(1, 200) AS i;

-- ---------------------------------------------------------------------
-- Notas simuladas
--   habilidad  : talento propio de cada estudiante (normal, media 0, desv 6)
--   dificultad : cada materia es más fácil o más difícil
--   base       = 2 + 0.6·asistencia + 1.2·horas + habilidad + dificultad
--   parciales y examen = base + ruido aleatorio, recortados a [0, 100]
--   Normal aleatoria con Box-Muller: sqrt(-2·ln u1) · cos(2π·u2)
-- ---------------------------------------------------------------------
CREATE TEMP TABLE tmp_habilidad AS
SELECT id AS estudiante_id,
       6 * SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random()) AS habilidad
FROM estudiantes;

ALTER TABLE notas DISABLE TRIGGER trg_notas_auditoria;   -- la carga inicial no se audita

INSERT INTO notas (estudiante_id, materia_id, periodo, parcial1, parcial2, examen_final, asistencia_pct, horas_estudio)
SELECT  estudiante_id, materia_id, '2026-II',
        ROUND(GREATEST(0, LEAST(100, base + 0 + 8  * z1))),
        ROUND(GREATEST(0, LEAST(100, base + 2 + 8  * z2))),
        ROUND(GREATEST(0, LEAST(100, base - 1 + 10 * z3))),
        asistencia,
        horas
FROM (
    SELECT  a.*,
            2 + 0.6 * a.asistencia + 1.2 * a.horas + a.habilidad + a.dificultad AS base
    FROM (
        SELECT  r.*,
                ROUND(GREATEST(0, LEAST(25, 6 + 0.08 * (r.asistencia - 80) + 3 * r.z4))::NUMERIC, 1) AS horas
        FROM (
            SELECT  h.estudiante_id,
                    m.id AS materia_id,
                    h.habilidad,
                    CASE m.nombre
                        WHEN 'Cálculo I'      THEN -8
                        WHEN 'Física I'       THEN -5
                        WHEN 'Estadística'    THEN -2
                        WHEN 'Programación I' THEN  0
                        WHEN 'Bases de Datos' THEN  3
                        WHEN 'Inglés Técnico' THEN  6
                    END AS dificultad,
                    ROUND(GREATEST(30, LEAST(100,
                        80 + 12 * SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random())))::NUMERIC, 1) AS asistencia,
                    SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random()) AS z1,
                    SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random()) AS z2,
                    SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random()) AS z3,
                    SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random()) AS z4
            FROM tmp_habilidad h
            CROSS JOIN materias m
            WHERE random() < 0.80          -- cada estudiante cursa ~80% de las materias
        ) r
    ) a
) b;

ALTER TABLE notas ENABLE TRIGGER trg_notas_auditoria;
DROP TABLE tmp_habilidad;

-- >>>>>>>>>>>>>>>> 06_supabase_security.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  06_supabase_security.sql  ·  SOLO PARA SUPABASE
--  (En un PostgreSQL local no existen los roles anon / authenticated:
--   este archivo se omite allí.)
--
--  Row Level Security (RLS): cada fila se protege con políticas.
--   * anon          = visitante sin sesión → solo puede LEER
--   * authenticated = usuario con sesión (docente/admin) → puede EDITAR
-- =====================================================================

ALTER TABLE carreras        ENABLE ROW LEVEL SECURITY;
ALTER TABLE estudiantes     ENABLE ROW LEVEL SECURITY;
ALTER TABLE materias        ENABLE ROW LEVEL SECURITY;
ALTER TABLE notas           ENABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria_notas ENABLE ROW LEVEL SECURITY;

-- Lectura pública (para que el dashboard se vea sin iniciar sesión)
CREATE POLICY lectura_carreras    ON carreras    FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY lectura_estudiantes ON estudiantes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY lectura_materias    ON materias    FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY lectura_notas       ON notas       FOR SELECT TO anon, authenticated USING (true);

-- Escritura solo con sesión iniciada
CREATE POLICY escritura_carreras    ON carreras    FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY escritura_estudiantes ON estudiantes FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY escritura_materias    ON materias    FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY escritura_notas       ON notas       FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- La auditoría solo la ven usuarios con sesión; nadie la escribe a mano (lo hace el trigger)
CREATE POLICY lectura_auditoria ON auditoria_notas FOR SELECT TO authenticated USING (true);

-- Permitir llamar a las funciones estadísticas desde la web (supabase.rpc)
GRANT EXECUTE ON FUNCTION fn_regresion(TEXT, INT)        TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_predecir(NUMERIC, TEXT, INT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_boxplot(INT)                 TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_histograma(INT, INT)         TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_ficha_estudiante(INT)        TO anon, authenticated;

-- Cambios en vivo: la web recibe un aviso cada vez que cambia una nota
ALTER PUBLICATION supabase_realtime ADD TABLE notas, estudiantes;

-- >>>>>>>>>>>>>>>> 08_filtros_dashboard.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  08_filtros_dashboard.sql · Funciones con FILTROS para el Dashboard
--  Las vistas de 02_views.sql calculan sobre TODAS las notas. Estas
--  funciones hacen lo mismo pero filtrando por materia y/o carrera, para
--  que los chips del Dashboard sigan calculándose dentro de PostgreSQL.
--  En todas: NULL = "sin filtro".
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) KPIs (tarjetas del Dashboard) con filtro de materia y carrera
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_kpis(p_materia_id INT DEFAULT NULL, p_carrera_id INT DEFAULT NULL)
RETURNS TABLE (
    total_estudiantes   BIGINT,
    total_materias      BIGINT,
    total_registros     BIGINT,
    promedio_general    NUMERIC,
    mediana             NUMERIC,
    desviacion_estandar NUMERIC,
    pct_aprobados       NUMERIC,
    nota_minima         NUMERIC,
    nota_maxima         NUMERIC,
    asistencia_promedio NUMERIC
)
LANGUAGE sql STABLE AS $$
    SELECT
        -- Sin filtros se cuentan todos los estudiantes (aunque aún no tengan notas)
        CASE WHEN p_materia_id IS NULL AND p_carrera_id IS NULL
             THEN (SELECT COUNT(*) FROM estudiantes)
             ELSE COUNT(DISTINCT n.estudiante_id) END,
        COUNT(DISTINCT n.materia_id),
        COUNT(*),
        ROUND(AVG(n.nota_final), 2),
        ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY n.nota_final)::NUMERIC, 2),
        ROUND(STDDEV_SAMP(n.nota_final), 2),
        ROUND(100.0 * COUNT(*) FILTER (WHERE n.estado = 'Aprobado') / NULLIF(COUNT(*), 0), 1),
        MIN(n.nota_final),
        MAX(n.nota_final),
        ROUND(AVG(n.asistencia_pct), 1)
    FROM notas n
    JOIN estudiantes e ON e.id = n.estudiante_id
    WHERE (p_materia_id IS NULL OR n.materia_id = p_materia_id)
      AND (p_carrera_id IS NULL OR e.carrera_id = p_carrera_id);
$$;

-- ---------------------------------------------------------------------
-- 2) Rendimiento por materia, opcionalmente solo de una carrera
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_resumen_materia(p_carrera_id INT DEFAULT NULL)
RETURNS TABLE (materia_id INT, materia TEXT, n BIGINT, media NUMERIC, desviacion NUMERIC, pct_aprobados NUMERIC)
LANGUAGE sql STABLE AS $$
    SELECT  m.id,
            m.nombre::TEXT,
            COUNT(x.id),
            ROUND(AVG(x.nota_final), 2),
            ROUND(STDDEV_SAMP(x.nota_final), 2),
            ROUND(100.0 * COUNT(x.id) FILTER (WHERE x.estado = 'Aprobado') / NULLIF(COUNT(x.id), 0), 1)
    FROM materias m
    LEFT JOIN (
        SELECT n.* FROM notas n
        JOIN estudiantes e ON e.id = n.estudiante_id
        WHERE p_carrera_id IS NULL OR e.carrera_id = p_carrera_id
    ) x ON x.materia_id = m.id
    GROUP BY m.id, m.nombre
    ORDER BY m.id;
$$;

-- ---------------------------------------------------------------------
-- 3) Rendimiento por carrera, opcionalmente solo de una materia
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_resumen_carrera(p_materia_id INT DEFAULT NULL)
RETURNS TABLE (carrera_id INT, carrera TEXT, estudiantes BIGINT, registros BIGINT, media NUMERIC, desviacion NUMERIC, pct_aprobados NUMERIC)
LANGUAGE sql STABLE AS $$
    SELECT  c.id,
            c.nombre::TEXT,
            COUNT(DISTINCT x.estudiante_id),
            COUNT(x.id),
            ROUND(AVG(x.nota_final), 2),
            ROUND(STDDEV_SAMP(x.nota_final), 2),
            ROUND(100.0 * COUNT(x.id) FILTER (WHERE x.estado = 'Aprobado') / NULLIF(COUNT(x.id), 0), 1)
    FROM carreras c
    LEFT JOIN (
        SELECT n.*, e.carrera_id FROM notas n
        JOIN estudiantes e ON e.id = n.estudiante_id
        WHERE p_materia_id IS NULL OR n.materia_id = p_materia_id
    ) x ON x.carrera_id = c.id
    GROUP BY c.id, c.nombre
    ORDER BY c.id;
$$;

-- ---------------------------------------------------------------------
-- 4) Histograma: ahora también filtra por carrera (reemplaza la versión de 2 parámetros)
-- ---------------------------------------------------------------------
DROP FUNCTION IF EXISTS fn_histograma(INT, INT);
CREATE OR REPLACE FUNCTION fn_histograma(
    p_materia_id INT DEFAULT NULL,
    p_ancho      INT DEFAULT 10,
    p_carrera_id INT DEFAULT NULL
)
RETURNS TABLE (intervalo TEXT, li INT, ls INT, fi BIGINT, hi NUMERIC)
LANGUAGE sql STABLE AS $$
    WITH clases AS (
        SELECT g * p_ancho AS li, LEAST((g + 1) * p_ancho, 100) AS ls
        FROM generate_series(0, CEIL(100.0 / p_ancho)::INT - 1) AS g
    ),
    datos AS (
        SELECT n.nota_final AS y
        FROM notas n
        JOIN estudiantes e ON e.id = n.estudiante_id
        WHERE (p_materia_id IS NULL OR n.materia_id = p_materia_id)
          AND (p_carrera_id IS NULL OR e.carrera_id = p_carrera_id)
    )
    SELECT  '[' || c.li || ', ' || c.ls || CASE WHEN c.ls = 100 THEN ']' ELSE ')' END,
            c.li, c.ls,
            COUNT(d.y),
            ROUND(COUNT(d.y)::NUMERIC / NULLIF((SELECT COUNT(*) FROM datos), 0), 4)
    FROM clases c
    LEFT JOIN datos d
           ON d.y >= c.li AND (d.y < c.ls OR (c.ls = 100 AND d.y <= 100))
    GROUP BY c.li, c.ls
    ORDER BY c.li;
$$;

-- Permisos para llamarlas desde la web (supabase.rpc)
GRANT EXECUTE ON FUNCTION fn_kpis(INT, INT)              TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_resumen_materia(INT)        TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_resumen_carrera(INT)        TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_histograma(INT, INT, INT)   TO anon, authenticated;
