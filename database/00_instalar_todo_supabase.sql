-- INSTALACIÓN COMPLETA · Gestión de Exámenes (pegar en el SQL Editor de Supabase)
-- Generado a partir de 01..06. Borra el modelo provisional si existe. Para PostgreSQL local, omite la sección 06.

-- >>>>>>>>>>>>>>>> 01_schema.sql <<<<<<<<<<<<<<<<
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

-- >>>>>>>>>>>>>>>> 02_views.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  02_views.sql · Vistas: consultas guardadas que la web lee como tablas
--  security_invoker = true → respetan los permisos de quien consulta (Supabase)
--
--  REGLAS DE NEGOCIO (decididas para el proyecto; cambiarlas aquí si el grupo decide otra cosa)
--   · Si un alumno repite una práctica, cuenta su MEJOR intento.
--   · Nota final = 60 % promedio de exámenes + 40 % promedio de prácticas.
--     (si solo tiene una de las dos, la nota final es esa)
--   · Se aprueba con 51.
-- =====================================================================

DROP VIEW IF EXISTS v_profesores, v_correlaciones, v_frecuencias, v_kpis_generales,
                    v_resumen_dificultad_modalidad, v_resumen_practica, v_resumen_examen,
                    v_practica_detalle, v_examen_detalle, v_grupos, v_resumen_alumno,
                    v_mejor_practica CASCADE;

-- ---------------------------------------------------------------------
-- 1) Mejor intento de cada alumno en cada práctica
-- ---------------------------------------------------------------------
CREATE VIEW v_mejor_practica WITH (security_invoker = true) AS
SELECT  matricula,
        cod_practica,
        MAX(nota)  AS nota,
        COUNT(*)   AS intentos
FROM alumno_practica
GROUP BY matricula, cod_practica;

-- ---------------------------------------------------------------------
-- 2) Resumen por alumno: promedios, nota final y estado
--    Uso en la web: página Alumnos, KPIs, histograma, regresión
-- ---------------------------------------------------------------------
CREATE VIEW v_resumen_alumno WITH (security_invoker = true) AS
WITH ex AS (
    SELECT matricula, COUNT(*) AS n_examenes, AVG(nota) AS prom
    FROM alumno_examen GROUP BY matricula
),
pr AS (
    SELECT matricula, COUNT(*) AS n_practicas, AVG(nota) AS prom, SUM(intentos) AS intentos
    FROM v_mejor_practica GROUP BY matricula
),
base AS (
    SELECT  a.matricula, a.nombre, a.ci, a.id_grupo, g.paralelo,
            COALESCE(ex.n_examenes, 0)  AS n_examenes,
            ROUND(ex.prom, 2)           AS promedio_examenes,
            COALESCE(pr.n_practicas, 0) AS practicas_realizadas,
            COALESCE(pr.intentos - pr.n_practicas, 0) AS intentos_extra,
            ROUND(pr.prom, 2)           AS promedio_practicas,
            ROUND(CASE WHEN ex.prom IS NOT NULL AND pr.prom IS NOT NULL
                       THEN 0.6 * ex.prom + 0.4 * pr.prom
                       ELSE COALESCE(ex.prom, pr.prom) END, 2) AS nota_final
    FROM alumno a
    JOIN grupo g    ON g.id_grupo = a.id_grupo
    LEFT JOIN ex    ON ex.matricula = a.matricula
    LEFT JOIN pr    ON pr.matricula = a.matricula
)
SELECT  *,
        CASE WHEN nota_final IS NULL THEN 'Sin notas'
             WHEN nota_final >= 51  THEN 'Aprobado'
             ELSE 'Reprobado' END AS estado
FROM base;

-- ---------------------------------------------------------------------
-- 3) Grupos con la cantidad REAL de alumnos (dato derivado, siempre correcto)
-- ---------------------------------------------------------------------
CREATE VIEW v_grupos WITH (security_invoker = true) AS
SELECT  g.id_grupo, g.paralelo, g.cupo,
        COUNT(r.matricula)                                         AS cantidad_alumnos,
        ROUND(100.0 * COUNT(r.matricula) / g.cupo, 1)              AS ocupacion_pct,
        ROUND(AVG(r.nota_final), 2)                                AS promedio_final,
        ROUND(100.0 * COUNT(*) FILTER (WHERE r.estado = 'Aprobado')
              / NULLIF(COUNT(r.nota_final), 0), 1)                  AS pct_aprobados
FROM grupo g
LEFT JOIN v_resumen_alumno r ON r.id_grupo = g.id_grupo
GROUP BY g.id_grupo, g.paralelo, g.cupo
ORDER BY g.paralelo;

-- ---------------------------------------------------------------------
-- 4) Detalle de notas de exámenes (JOIN de 4 tablas) · página Evaluaciones
-- ---------------------------------------------------------------------
CREATE VIEW v_examen_detalle WITH (security_invoker = true) AS
SELECT  ae.matricula, a.nombre AS alumno, a.id_grupo, g.paralelo,
        ae.nro_examen, e.fecha, e.nro_preguntas,
        ae.nota,
        CASE WHEN ae.nota >= 51 THEN 'Aprobado' ELSE 'Reprobado' END AS estado,
        ae.actualizado_en
FROM alumno_examen ae
JOIN alumno a ON a.matricula = ae.matricula
JOIN grupo g  ON g.id_grupo = a.id_grupo
JOIN examen e ON e.nro_examen = ae.nro_examen;

-- ---------------------------------------------------------------------
-- 5) Detalle de notas de prácticas, con número de intento y si es el mejor
-- ---------------------------------------------------------------------
CREATE VIEW v_practica_detalle WITH (security_invoker = true) AS
SELECT  ap.matricula, a.nombre AS alumno, a.id_grupo, g.paralelo,
        ap.cod_practica, p.titulo, p.grado_dificultad, p.modalidad,
        ap.fecha, ap.nota,
        CASE WHEN ap.nota >= 51 THEN 'Aprobado' ELSE 'Reprobado' END AS estado,
        ROW_NUMBER() OVER (PARTITION BY ap.matricula, ap.cod_practica ORDER BY ap.fecha) AS nro_intento,
        ap.nota = MAX(ap.nota) OVER (PARTITION BY ap.matricula, ap.cod_practica)        AS es_mejor_intento,
        ap.actualizado_en
FROM alumno_practica ap
JOIN alumno a   ON a.matricula = ap.matricula
JOIN grupo g    ON g.id_grupo = a.id_grupo
JOIN practica p ON p.cod_practica = ap.cod_practica;

-- ---------------------------------------------------------------------
-- 6) Estadística por examen · ¿más preguntas = peor nota?
-- ---------------------------------------------------------------------
CREATE VIEW v_resumen_examen WITH (security_invoker = true) AS
SELECT  e.nro_examen, e.fecha, e.nro_preguntas,
        COUNT(ae.nota)                                   AS n,
        ROUND(AVG(ae.nota), 2)                           AS media,
        ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ae.nota)::NUMERIC, 2) AS mediana,
        ROUND(STDDEV_SAMP(ae.nota), 2)                   AS desviacion,
        MIN(ae.nota) AS minimo, MAX(ae.nota) AS maximo,
        ROUND(100.0 * COUNT(*) FILTER (WHERE ae.nota >= 51) / NULLIF(COUNT(ae.nota), 0), 1) AS pct_aprobados
FROM examen e
LEFT JOIN alumno_examen ae ON ae.nro_examen = e.nro_examen
GROUP BY e.nro_examen, e.fecha, e.nro_preguntas
ORDER BY e.fecha;

-- ---------------------------------------------------------------------
-- 7) Estadística por práctica (mejores intentos) + quién la diseñó
-- ---------------------------------------------------------------------
CREATE VIEW v_resumen_practica WITH (security_invoker = true) AS
SELECT  p.cod_practica, p.titulo, p.grado_dificultad, p.modalidad,
        COUNT(m.nota)                                    AS n,
        ROUND(AVG(m.nota), 2)                            AS media,
        ROUND(STDDEV_SAMP(m.nota), 2)                    AS desviacion,
        ROUND(100.0 * COUNT(*) FILTER (WHERE m.nota >= 51) / NULLIF(COUNT(m.nota), 0), 1) AS pct_aprobados,
        COALESCE(SUM(m.intentos - 1), 0)                 AS repeticiones,
        (SELECT STRING_AGG(pr.nombre, ', ' ORDER BY pr.nombre)
           FROM profesor_practica pp JOIN profesor pr ON pr.dni = pp.dni
          WHERE pp.cod_practica = p.cod_practica)        AS disenada_por
FROM practica p
LEFT JOIN v_mejor_practica m ON m.cod_practica = p.cod_practica
GROUP BY p.cod_practica, p.titulo, p.grado_dificultad, p.modalidad
ORDER BY p.cod_practica;

-- ---------------------------------------------------------------------
-- 8) Comparación por dificultad y modalidad · ¿las difíciles bajan la nota?
-- ---------------------------------------------------------------------
CREATE VIEW v_resumen_dificultad_modalidad WITH (security_invoker = true) AS
SELECT  p.grado_dificultad, p.modalidad,
        COUNT(m.nota)                   AS n,
        ROUND(AVG(m.nota), 2)           AS media,
        ROUND(STDDEV_SAMP(m.nota), 2)   AS desviacion,
        ROUND(100.0 * COUNT(*) FILTER (WHERE m.nota >= 51) / NULLIF(COUNT(m.nota), 0), 1) AS pct_aprobados
FROM practica p
JOIN v_mejor_practica m ON m.cod_practica = p.cod_practica
GROUP BY p.grado_dificultad, p.modalidad;

-- ---------------------------------------------------------------------
-- 9) KPIs generales (sobre la nota final de cada alumno)
-- ---------------------------------------------------------------------
CREATE VIEW v_kpis_generales WITH (security_invoker = true) AS
SELECT  (SELECT COUNT(*) FROM alumno)               AS total_alumnos,
        COUNT(nota_final)                           AS alumnos_con_notas,
        (SELECT COUNT(*) FROM alumno_examen)        AS notas_examen,
        (SELECT COUNT(*) FROM alumno_practica)      AS notas_practica,
        ROUND(AVG(nota_final), 2)                   AS promedio_final,
        ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY nota_final)::NUMERIC, 2) AS mediana,
        ROUND(STDDEV_SAMP(nota_final), 2)           AS desviacion_estandar,
        ROUND(100.0 * COUNT(*) FILTER (WHERE estado = 'Aprobado') / NULLIF(COUNT(nota_final), 0), 1) AS pct_aprobados,
        MIN(nota_final) AS nota_minima,
        MAX(nota_final) AS nota_maxima
FROM v_resumen_alumno;

-- ---------------------------------------------------------------------
-- 10) Tabla de frecuencias de la nota final (10 intervalos)
-- ---------------------------------------------------------------------
CREATE VIEW v_frecuencias WITH (security_invoker = true) AS
WITH clases AS (
    SELECT g AS clase, (g - 1) * 10 AS li, g * 10 AS ls FROM generate_series(1, 10) AS g
),
conteo AS (
    SELECT LEAST(WIDTH_BUCKET(nota_final, 0, 100, 10), 10) AS clase, COUNT(*) AS fi
    FROM v_resumen_alumno WHERE nota_final IS NOT NULL
    GROUP BY 1
)
SELECT  cl.clase,
        '[' || cl.li || ', ' || cl.ls || CASE WHEN cl.clase = 10 THEN ']' ELSE ')' END AS intervalo,
        ((cl.li + cl.ls) / 2.0)::NUMERIC(5,1)                                   AS marca_clase,
        COALESCE(co.fi, 0)                                                      AS fi,
        ROUND(COALESCE(co.fi, 0)::NUMERIC / NULLIF(SUM(COALESCE(co.fi, 0)) OVER (), 0), 4) AS hi,
        SUM(COALESCE(co.fi, 0)) OVER (ORDER BY cl.clase)                        AS "Fi",
        ROUND(SUM(COALESCE(co.fi, 0)) OVER (ORDER BY cl.clase)::NUMERIC
              / NULLIF(SUM(COALESCE(co.fi, 0)) OVER (), 0), 4)                  AS "Hi"
FROM clases cl
LEFT JOIN conteo co USING (clase)
ORDER BY cl.clase;

-- ---------------------------------------------------------------------
-- 11) Matriz de correlación de Pearson entre variables de cada alumno
-- ---------------------------------------------------------------------
CREATE VIEW v_correlaciones WITH (security_invoker = true) AS
WITH v AS (
    SELECT * FROM v_resumen_alumno
    WHERE promedio_examenes IS NOT NULL AND promedio_practicas IS NOT NULL
)
SELECT x.variable_x, y.variable_y, ROUND(CORR(x.valor, y.valor)::NUMERIC, 4) AS r
FROM v
CROSS JOIN LATERAL (VALUES
    ('promedio_examenes',    v.promedio_examenes::FLOAT8),
    ('promedio_practicas',   v.promedio_practicas::FLOAT8),
    ('nota_final',           v.nota_final::FLOAT8),
    ('practicas_realizadas', v.practicas_realizadas::FLOAT8),
    ('intentos_extra',       v.intentos_extra::FLOAT8)
) AS x(variable_x, valor)
CROSS JOIN LATERAL (VALUES
    ('promedio_examenes',    v.promedio_examenes::FLOAT8),
    ('promedio_practicas',   v.promedio_practicas::FLOAT8),
    ('nota_final',           v.nota_final::FLOAT8),
    ('practicas_realizadas', v.practicas_realizadas::FLOAT8),
    ('intentos_extra',       v.intentos_extra::FLOAT8)
) AS y(variable_y, valor)
GROUP BY x.variable_x, y.variable_y;

-- ---------------------------------------------------------------------
-- 12) Profesores con cuántas prácticas diseñaron y cómo les va a los alumnos en ellas
-- ---------------------------------------------------------------------
CREATE VIEW v_profesores WITH (security_invoker = true) AS
SELECT  pr.dni, pr.nombre, pr.telefono,
        COUNT(DISTINCT pp.cod_practica)  AS practicas_disenadas,
        ROUND(AVG(m.nota), 2)            AS media_en_sus_practicas
FROM profesor pr
LEFT JOIN profesor_practica pp ON pp.dni = pr.dni
LEFT JOIN v_mejor_practica m   ON m.cod_practica = pp.cod_practica
GROUP BY pr.dni, pr.nombre, pr.telefono;

-- >>>>>>>>>>>>>>>> 03_functions.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  03_functions.sql · Funciones estadísticas (se llaman con supabase.rpc)
--  Parámetros comunes (NULL = sin filtro):
--    p_grupo      → id_grupo (G01, G02…)
--    p_fuente     → qué nota se analiza: 'final' (nota final de cada alumno),
--                   'examenes' (cada nota de examen) o 'practicas' (mejor intento de cada práctica)
--    p_dificultad → solo para 'practicas': 'facil' | 'medio' | 'dificil'
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) Base de todas las demás: devuelve las notas a analizar según los filtros
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_notas(
    p_grupo      VARCHAR DEFAULT NULL,
    p_fuente     TEXT    DEFAULT 'final',
    p_dificultad TEXT    DEFAULT NULL
)
RETURNS TABLE (matricula VARCHAR, y NUMERIC)
LANGUAGE plpgsql STABLE AS $$
BEGIN
    IF p_fuente NOT IN ('final', 'examenes', 'practicas') THEN
        RAISE EXCEPTION 'Fuente no válida: %. Use final, examenes o practicas', p_fuente;
    END IF;

    RETURN QUERY
    SELECT r.matricula, r.nota_final
    FROM v_resumen_alumno r
    WHERE p_fuente = 'final' AND r.nota_final IS NOT NULL
      AND (p_grupo IS NULL OR r.id_grupo = p_grupo)
    UNION ALL
    SELECT ae.matricula, ae.nota
    FROM alumno_examen ae JOIN alumno a ON a.matricula = ae.matricula
    WHERE p_fuente = 'examenes' AND (p_grupo IS NULL OR a.id_grupo = p_grupo)
    UNION ALL
    SELECT m.matricula, m.nota
    FROM v_mejor_practica m
    JOIN alumno a   ON a.matricula = m.matricula
    JOIN practica p ON p.cod_practica = m.cod_practica
    WHERE p_fuente = 'practicas' AND (p_grupo IS NULL OR a.id_grupo = p_grupo)
      AND (p_dificultad IS NULL OR p.grado_dificultad = p_dificultad);
END;
$$;

-- ---------------------------------------------------------------------
-- 1) KPIs con filtros (tarjetas del Dashboard)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_kpis(p_grupo VARCHAR DEFAULT NULL, p_fuente TEXT DEFAULT 'final')
RETURNS TABLE (
    total_alumnos BIGINT, total_registros BIGINT, promedio NUMERIC, mediana NUMERIC,
    desviacion NUMERIC, pct_aprobados NUMERIC, minimo NUMERIC, maximo NUMERIC
)
LANGUAGE sql STABLE AS $$
    SELECT  CASE WHEN p_grupo IS NULL THEN (SELECT COUNT(*) FROM alumno)
                 ELSE (SELECT COUNT(*) FROM alumno WHERE id_grupo = p_grupo) END,
            COUNT(*),
            ROUND(AVG(y), 2),
            ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY y)::NUMERIC, 2),
            ROUND(STDDEV_SAMP(y), 2),
            ROUND(100.0 * COUNT(*) FILTER (WHERE y >= 51) / NULLIF(COUNT(*), 0), 1),
            MIN(y), MAX(y)
    FROM fn_notas(p_grupo, p_fuente);
$$;

-- ---------------------------------------------------------------------
-- 2) Rendimiento por examen, opcionalmente de un solo grupo
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_resumen_examen(p_grupo VARCHAR DEFAULT NULL)
RETURNS TABLE (nro_examen VARCHAR, fecha DATE, nro_preguntas INT, n BIGINT, media NUMERIC, desviacion NUMERIC, pct_aprobados NUMERIC)
LANGUAGE sql STABLE AS $$
    SELECT  e.nro_examen, e.fecha, e.nro_preguntas,
            COUNT(x.nota),
            ROUND(AVG(x.nota), 2),
            ROUND(STDDEV_SAMP(x.nota), 2),
            ROUND(100.0 * COUNT(*) FILTER (WHERE x.nota >= 51) / NULLIF(COUNT(x.nota), 0), 1)
    FROM examen e
    LEFT JOIN (
        SELECT ae.* FROM alumno_examen ae JOIN alumno a ON a.matricula = ae.matricula
        WHERE p_grupo IS NULL OR a.id_grupo = p_grupo
    ) x ON x.nro_examen = e.nro_examen
    GROUP BY e.nro_examen, e.fecha, e.nro_preguntas
    ORDER BY e.fecha;
$$;

-- ---------------------------------------------------------------------
-- 3) Rendimiento por grupo (paralelo) para la fuente elegida
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_resumen_grupo(p_fuente TEXT DEFAULT 'final')
RETURNS TABLE (id_grupo VARCHAR, paralelo CHAR, n BIGINT, media NUMERIC, desviacion NUMERIC, pct_aprobados NUMERIC)
LANGUAGE sql STABLE AS $$
    SELECT  g.id_grupo, g.paralelo,
            COUNT(d.y),
            ROUND(AVG(d.y), 2),
            ROUND(STDDEV_SAMP(d.y), 2),
            ROUND(100.0 * COUNT(*) FILTER (WHERE d.y >= 51) / NULLIF(COUNT(d.y), 0), 1)
    FROM grupo g
    LEFT JOIN LATERAL fn_notas(g.id_grupo, p_fuente) d ON TRUE
    GROUP BY g.id_grupo, g.paralelo
    ORDER BY g.paralelo;
$$;

-- ---------------------------------------------------------------------
-- 4) Histograma con ancho de intervalo configurable
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_histograma(
    p_grupo  VARCHAR DEFAULT NULL,
    p_ancho  INT     DEFAULT 10,
    p_fuente TEXT    DEFAULT 'final'
)
RETURNS TABLE (intervalo TEXT, li INT, ls INT, fi BIGINT, hi NUMERIC)
LANGUAGE sql STABLE AS $$
    WITH clases AS (
        SELECT g * p_ancho AS li, LEAST((g + 1) * p_ancho, 100) AS ls
        FROM generate_series(0, CEIL(100.0 / p_ancho)::INT - 1) AS g
    ),
    datos AS (SELECT y FROM fn_notas(p_grupo, p_fuente))
    SELECT  '[' || c.li || ', ' || c.ls || CASE WHEN c.ls = 100 THEN ']' ELSE ')' END,
            c.li, c.ls,
            COUNT(d.y),
            ROUND(COUNT(d.y)::NUMERIC / NULLIF((SELECT COUNT(*) FROM datos), 0), 4)
    FROM clases c
    LEFT JOIN datos d ON d.y >= c.li AND (d.y < c.ls OR (c.ls = 100 AND d.y <= 100))
    GROUP BY c.li, c.ls
    ORDER BY c.li;
$$;

-- ---------------------------------------------------------------------
-- 5) Diagrama de caja: cinco números + límites de Tukey + atípicos
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_boxplot(
    p_grupo      VARCHAR DEFAULT NULL,
    p_fuente     TEXT    DEFAULT 'final',
    p_dificultad TEXT    DEFAULT NULL
)
RETURNS TABLE (
    n BIGINT, minimo NUMERIC, q1 NUMERIC, mediana NUMERIC, q3 NUMERIC, maximo NUMERIC,
    ric NUMERIC, limite_inf NUMERIC, limite_sup NUMERIC, bigote_inf NUMERIC, bigote_sup NUMERIC, atipicos NUMERIC[]
)
LANGUAGE sql STABLE AS $$
    WITH datos AS (SELECT y FROM fn_notas(p_grupo, p_fuente, p_dificultad)),
    c AS (
        SELECT  COUNT(*) AS n, MIN(y) AS minimo,
                PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY y)::NUMERIC AS q1,
                PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY y)::NUMERIC AS mediana,
                PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY y)::NUMERIC AS q3,
                MAX(y) AS maximo
        FROM datos
    ),
    l AS (SELECT *, q3 - q1 AS ric, q1 - 1.5 * (q3 - q1) AS li, q3 + 1.5 * (q3 - q1) AS ls FROM c)
    SELECT  l.n, l.minimo, ROUND(l.q1, 2), ROUND(l.mediana, 2), ROUND(l.q3, 2), l.maximo,
            ROUND(l.ric, 2), ROUND(l.li, 2), ROUND(l.ls, 2),
            (SELECT MIN(y) FROM datos WHERE y >= l.li),
            (SELECT MAX(y) FROM datos WHERE y <= l.ls),
            (SELECT COALESCE(ARRAY_AGG(y ORDER BY y), '{}') FROM datos WHERE y < l.li OR y > l.ls)
    FROM l;
$$;

-- ---------------------------------------------------------------------
-- 6) REGRESIÓN LINEAL:  promedio de exámenes = a + b · x
--    x = promedio_practicas | practicas_realizadas | intentos_extra
--    Pregunta de fondo: ¿practicar ayuda a rendir mejor en los exámenes?
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_regresion(
    p_variable TEXT    DEFAULT 'promedio_practicas',
    p_grupo    VARCHAR DEFAULT NULL
)
RETURNS TABLE (
    variable TEXT, n BIGINT, pendiente NUMERIC, intercepto NUMERIC, r NUMERIC, r2 NUMERIC,
    error_estandar NUMERIC, media_x NUMERIC, media_y NUMERIC
)
LANGUAGE plpgsql STABLE AS $$
BEGIN
    IF p_variable NOT IN ('promedio_practicas', 'practicas_realizadas', 'intentos_extra') THEN
        RAISE EXCEPTION 'Variable no válida: %. Use promedio_practicas, practicas_realizadas o intentos_extra', p_variable;
    END IF;

    RETURN QUERY
    SELECT  p_variable,
            REGR_COUNT(y, x),
            ROUND(REGR_SLOPE(y, x)::NUMERIC, 4),
            ROUND(REGR_INTERCEPT(y, x)::NUMERIC, 4),
            ROUND(CORR(y, x)::NUMERIC, 4),
            ROUND(REGR_R2(y, x)::NUMERIC, 4),
            -- error estándar de la estimación: raíz(SCE / (n − 2))
            ROUND(SQRT((REGR_SYY(y, x) - REGR_SXY(y, x)^2 / NULLIF(REGR_SXX(y, x), 0))
                       / NULLIF(REGR_COUNT(y, x) - 2, 0))::NUMERIC, 4),
            ROUND(REGR_AVGX(y, x)::NUMERIC, 2),
            ROUND(REGR_AVGY(y, x)::NUMERIC, 2)
    FROM (
        SELECT  CASE p_variable
                    WHEN 'promedio_practicas'   THEN r.promedio_practicas
                    WHEN 'practicas_realizadas' THEN r.practicas_realizadas
                    WHEN 'intentos_extra'       THEN r.intentos_extra
                END::FLOAT8 AS x,
                r.promedio_examenes::FLOAT8 AS y
        FROM v_resumen_alumno r
        WHERE r.promedio_examenes IS NOT NULL AND r.promedio_practicas IS NOT NULL
          AND (p_grupo IS NULL OR r.id_grupo = p_grupo)
    ) datos;
END;
$$;

-- ---------------------------------------------------------------------
-- 7) PREDICCIÓN: ŷ = a + b·x, recortada al rango 0–100
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_predecir(
    p_x        NUMERIC,
    p_variable TEXT    DEFAULT 'promedio_practicas',
    p_grupo    VARCHAR DEFAULT NULL
)
RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
    SELECT ROUND(GREATEST(0, LEAST(100, intercepto + pendiente * p_x)), 2)
    FROM fn_regresion(p_variable, p_grupo);
$$;

-- ---------------------------------------------------------------------
-- 8) FICHA DEL ALUMNO: cada evaluación con su nota y el promedio del curso en esa evaluación
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_ficha_alumno(p_matricula VARCHAR)
RETURNS TABLE (tipo TEXT, codigo VARCHAR, descripcion TEXT, fecha DATE, nota NUMERIC,
               promedio_curso NUMERIC, diferencia NUMERIC, intentos BIGINT)
LANGUAGE sql STABLE AS $$
    SELECT  'Examen', ae.nro_examen, 'Examen ' || ae.nro_examen || ' (' || e.nro_preguntas || ' preguntas)',
            e.fecha, ae.nota, re.media, ROUND(ae.nota - re.media, 2), 1::BIGINT
    FROM alumno_examen ae
    JOIN examen e            ON e.nro_examen = ae.nro_examen
    JOIN v_resumen_examen re ON re.nro_examen = ae.nro_examen
    WHERE ae.matricula = p_matricula
    UNION ALL
    SELECT  'Práctica', m.cod_practica, p.titulo,
            (SELECT MAX(ap.fecha) FROM alumno_practica ap WHERE ap.matricula = m.matricula AND ap.cod_practica = m.cod_practica),
            m.nota, rp.media, ROUND(m.nota - rp.media, 2), m.intentos
    FROM v_mejor_practica m
    JOIN practica p            ON p.cod_practica = m.cod_practica
    JOIN v_resumen_practica rp ON rp.cod_practica = m.cod_practica
    WHERE m.matricula = p_matricula
    ORDER BY 4;
$$;

-- >>>>>>>>>>>>>>>> 04_triggers.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  04_triggers.sql · Reglas automáticas dentro de la base
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) CUPO DEL GRUPO: no se puede inscribir (ni mover) a un alumno a un
--    grupo lleno, ni bajar el cupo por debajo de los alumnos que ya tiene.
--    Así "cantidad de alumnos" nunca se guarda a mano: se calcula (v_grupos).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_validar_cupo()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
    v_cupo     INT;
    v_inscritos INT;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.id_grupo = OLD.id_grupo THEN
        RETURN NEW;   -- no cambió de grupo
    END IF;
    SELECT cupo INTO v_cupo FROM grupo WHERE id_grupo = NEW.id_grupo FOR UPDATE;
    SELECT COUNT(*) INTO v_inscritos FROM alumno WHERE id_grupo = NEW.id_grupo;
    IF v_inscritos >= v_cupo THEN
        RAISE EXCEPTION 'El grupo % está lleno (cupo de % alumnos)', NEW.id_grupo, v_cupo
              USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_alumno_cupo ON alumno;
CREATE TRIGGER trg_alumno_cupo
BEFORE INSERT OR UPDATE OF id_grupo ON alumno
FOR EACH ROW EXECUTE FUNCTION trg_fn_validar_cupo();

CREATE OR REPLACE FUNCTION trg_fn_validar_reduccion_cupo()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_inscritos INT;
BEGIN
    SELECT COUNT(*) INTO v_inscritos FROM alumno WHERE id_grupo = NEW.id_grupo;
    IF NEW.cupo < v_inscritos THEN
        RAISE EXCEPTION 'El grupo % ya tiene % alumnos: el cupo no puede ser menor', NEW.id_grupo, v_inscritos
              USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_grupo_cupo ON grupo;
CREATE TRIGGER trg_grupo_cupo
BEFORE UPDATE OF cupo ON grupo
FOR EACH ROW EXECUTE FUNCTION trg_fn_validar_reduccion_cupo();

-- ---------------------------------------------------------------------
-- 2) Fecha de última modificación de cada nota
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_marcar_actualizacion()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    NEW.actualizado_en := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_examen_actualizado ON alumno_examen;
CREATE TRIGGER trg_examen_actualizado BEFORE UPDATE ON alumno_examen
FOR EACH ROW EXECUTE FUNCTION trg_fn_marcar_actualizacion();

DROP TRIGGER IF EXISTS trg_practica_actualizado ON alumno_practica;
CREATE TRIGGER trg_practica_actualizado BEFORE UPDATE ON alumno_practica
FOR EACH ROW EXECUTE FUNCTION trg_fn_marcar_actualizacion();

-- ---------------------------------------------------------------------
-- 3) AUDITORÍA: guarda el antes y el después de cada cambio de nota,
--    tanto de exámenes como de prácticas (una sola función para ambas tablas;
--    TG_TABLE_NAME dice desde qué tabla se disparó).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_auditar_notas()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER            -- el usuario web no escribe directo en la auditoría
SET search_path = public AS $$
DECLARE
    fila      RECORD := COALESCE(NEW, OLD);
    v_eval    VARCHAR(3);
BEGIN
    v_eval := CASE TG_TABLE_NAME WHEN 'alumno_examen' THEN (to_jsonb(fila) ->> 'nro_examen')
                                 ELSE (to_jsonb(fila) ->> 'cod_practica') END;

    IF TG_OP = 'UPDATE' AND OLD.nota IS NOT DISTINCT FROM NEW.nota
       AND to_jsonb(OLD) - 'actualizado_en' = to_jsonb(NEW) - 'actualizado_en' THEN
        RETURN NEW;   -- no cambió nada real
    END IF;

    INSERT INTO auditoria_notas (tabla, matricula, evaluacion, operacion,
                                 nota_anterior, nota_nueva, valores_anteriores, valores_nuevos)
    VALUES (TG_TABLE_NAME, fila.matricula, v_eval, TG_OP,
            CASE WHEN TG_OP <> 'INSERT' THEN OLD.nota END,
            CASE WHEN TG_OP <> 'DELETE' THEN NEW.nota END,
            CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
            CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END);

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_examen_auditoria ON alumno_examen;
CREATE TRIGGER trg_examen_auditoria AFTER INSERT OR UPDATE OR DELETE ON alumno_examen
FOR EACH ROW EXECUTE FUNCTION trg_fn_auditar_notas();

DROP TRIGGER IF EXISTS trg_practica_auditoria ON alumno_practica;
CREATE TRIGGER trg_practica_auditoria AFTER INSERT OR UPDATE OR DELETE ON alumno_practica
FOR EACH ROW EXECUTE FUNCTION trg_fn_auditar_notas();

-- >>>>>>>>>>>>>>>> 05_seed.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  05_seed.sql · Datos de prueba (ficticios y reproducibles con setseed)
--  4 grupos · 160 alumnos · 4 exámenes · 8 prácticas · 4 profesores
--
--  Cómo se simulan las notas (para que la estadística muestre algo real):
--   · habilidad (normal, desv 7) y esfuerzo (0 a 1) propios de cada alumno
--   · cada paralelo tiene un pequeño efecto (A +3, B +1, C −1, D −3)
--   · PRÁCTICA = 58 + habilidad + 18·(esfuerzo − 0,5) + ajuste por dificultad
--                (fácil +8, medio 0, difícil −10) + 5 si es grupal + ruido
--     si sale menos de 51, a veces la repite una semana después y mejora
--   · EXAMEN  = 24 + 0,45·promedio de prácticas + 0,8·habilidad + 6·esfuerzo
--               − 0,25·(preguntas − 25) + ruido
--     → así practicar SÍ se relaciona con el examen (lo mide la regresión)
-- =====================================================================

-- Se borran sin disparar la auditoría ni el control de cupo
TRUNCATE auditoria_notas, profesor_practica, alumno_practica, alumno_examen,
         profesor, practica, examen, alumno, grupo;

SELECT setseed(0.42);

-- ---------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------
INSERT INTO grupo (id_grupo, paralelo, cupo) VALUES
    ('G01', 'A', 45), ('G02', 'B', 45), ('G03', 'C', 42), ('G04', 'D', 42);

INSERT INTO examen (nro_examen, nro_preguntas, fecha) VALUES
    ('E01', 20, DATE '2026-08-28'),
    ('E02', 30, DATE '2026-09-25'),
    ('E03', 25, DATE '2026-10-23'),
    ('E04', 40, DATE '2026-11-20');

INSERT INTO practica (cod_practica, titulo, grado_dificultad, modalidad) VALUES
    ('P01', 'Consultas SELECT básicas',      'facil',   'individual'),
    ('P02', 'Filtros y ordenamiento',        'facil',   'individual'),
    ('P03', 'JOIN entre tablas',             'medio',   'individual'),
    ('P04', 'Funciones de agregación',       'medio',   'grupal'),
    ('P05', 'Subconsultas',                  'dificil', 'individual'),
    ('P06', 'Diseño de un modelo ER',        'medio',   'grupal'),
    ('P07', 'Vistas y funciones',            'dificil', 'grupal'),
    ('P08', 'Triggers y transacciones',      'dificil', 'individual');

INSERT INTO profesor (dni, nombre, telefono) VALUES
    ('4812376', 'Ing. Ramiro Céspedes',  '70012345'),
    ('5521983', 'Ing. Mariela Arteaga',  '71234567'),
    ('6034519', 'Lic. Paola Gutiérrez',  '72345678'),
    ('3987654', 'Ing. Sergio Vaca',      '73456789');

INSERT INTO profesor_practica (dni, cod_practica, fecha_diseno) VALUES
    ('4812376', 'P01', DATE '2026-07-20'), ('4812376', 'P02', DATE '2026-07-22'),
    ('5521983', 'P03', DATE '2026-07-25'), ('5521983', 'P04', DATE '2026-07-28'),
    ('6034519', 'P04', DATE '2026-07-28'), ('6034519', 'P05', DATE '2026-08-01'),
    ('3987654', 'P06', DATE '2026-08-03'), ('3987654', 'P07', DATE '2026-08-05'),
    ('5521983', 'P07', DATE '2026-08-05'), ('3987654', 'P08', DATE '2026-08-08');

-- ---------------------------------------------------------------------
-- Alumnos: 40 por grupo, nombres combinados al azar, CI únicos
-- ---------------------------------------------------------------------
INSERT INTO alumno (matricula, nombre, ci, id_grupo)
SELECT  'MAT-' || LPAD(i::TEXT, 6, '0'),
        (ARRAY['Carlos','María','José','Ana','Luis','Valeria','Diego','Camila','Jorge','Daniela',
               'Andrés','Fernanda','Miguel','Gabriela','Ricardo','Natalia','Sebastián','Paola',
               'Mateo','Lucía','Rodrigo','Alejandra','Bruno','Sofía','Joaquín','Mariana'])[1 + FLOOR(random() * 26)::INT]
        || ' ' ||
        (ARRAY['Rojas','Vargas','Mamani','Quispe','Gutiérrez','Flores','Choque','Fernández','Suárez','Justiniano',
               'Rivero','Mendoza','Aguilera','Salvatierra','Peña','Arteaga','Vaca','Ortiz','Paz','Montaño'])[1 + FLOOR(random() * 20)::INT]
        || ' ' ||
        (ARRAY['Rojas','Vargas','Mamani','Quispe','Gutiérrez','Flores','Choque','Fernández','Suárez','Justiniano',
               'Rivero','Mendoza','Aguilera','Salvatierra','Peña','Arteaga','Vaca','Ortiz','Paz','Montaño'])[1 + FLOOR(random() * 20)::INT],
        (4000000 + i * 37 + FLOOR(random() * 30))::TEXT,       -- paso de 37 > 30 ⇒ nunca se repite
        'G0' || (1 + (i - 1) % 4)
FROM generate_series(1, 160) AS i;

-- Rasgos de cada alumno (solo para simular)
CREATE TEMP TABLE tmp_rasgos AS
SELECT  a.matricula,
        7 * SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random())
          + CASE a.id_grupo WHEN 'G01' THEN 3 WHEN 'G02' THEN 1 WHEN 'G03' THEN -1 ELSE -3 END AS habilidad,
        random() AS esfuerzo
FROM alumno a;

ALTER TABLE alumno_practica DISABLE TRIGGER trg_practica_auditoria;
ALTER TABLE alumno_examen   DISABLE TRIGGER trg_examen_auditoria;

-- ---------------------------------------------------------------------
-- Prácticas: primer intento (fecha de la práctica) …
-- ---------------------------------------------------------------------
-- (random() se calcula en la lista del SELECT interno para que se evalúe en CADA par
--  alumno-práctica; si se pone directo en el WHERE, PostgreSQL lo evalúa una vez por alumno)
CREATE TEMP TABLE tmp_practicas AS
SELECT  matricula, cod_practica, fecha, nota
FROM (
    SELECT  r.matricula, p.cod_practica,
            DATE '2026-08-14' + 10 * (SUBSTRING(p.cod_practica, 2)::INT - 1) AS fecha,
            ROUND(GREATEST(0, LEAST(100,
                58 + r.habilidad + 18 * (r.esfuerzo - 0.5)
                + CASE p.grado_dificultad WHEN 'facil' THEN 8 WHEN 'medio' THEN 0 ELSE -10 END
                + CASE p.modalidad WHEN 'grupal' THEN 5 ELSE 0 END
                + 9 * SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random())
            ))) AS nota,
            random() AS u,
            r.esfuerzo
    FROM tmp_rasgos r
    CROSS JOIN practica p
) x
WHERE u < 0.45 + 0.5 * esfuerzo;                  -- quien se esfuerza hace más prácticas

INSERT INTO alumno_practica (matricula, cod_practica, fecha, nota)
SELECT matricula, cod_practica, fecha, nota FROM tmp_practicas;

-- … y segundo intento para parte de los que no aprobaron
INSERT INTO alumno_practica (matricula, cod_practica, fecha, nota)
SELECT matricula, cod_practica, fecha + 7, nota2
FROM (SELECT *, LEAST(100, nota + ROUND(5 + random() * 15)) AS nota2, random() AS u FROM tmp_practicas) x
WHERE nota < 51 AND u < 0.6;

-- ---------------------------------------------------------------------
-- Exámenes: dependen del promedio de prácticas (mejores intentos)
-- ---------------------------------------------------------------------
INSERT INTO alumno_examen (matricula, nro_examen, nota)
SELECT matricula, nro_examen, nota
FROM (
    SELECT  r.matricula, e.nro_examen,
            ROUND(GREATEST(0, LEAST(100,
                24 + 0.45 * COALESCE(pp.prom, 45) + 0.8 * r.habilidad + 6 * r.esfuerzo
                - 0.25 * (e.nro_preguntas - 25)
                + 15 * SQRT(-2 * LN(1 - random())) * COS(2 * PI() * random())
            ))) AS nota,
            random() AS u
    FROM tmp_rasgos r
    CROSS JOIN examen e
    LEFT JOIN (SELECT matricula, AVG(nota) AS prom FROM v_mejor_practica GROUP BY matricula) pp
           ON pp.matricula = r.matricula
) x
WHERE u < 0.95;                                     -- algunos faltan a algún examen

ALTER TABLE alumno_practica ENABLE TRIGGER trg_practica_auditoria;
ALTER TABLE alumno_examen   ENABLE TRIGGER trg_examen_auditoria;

DROP TABLE tmp_rasgos, tmp_practicas;

-- >>>>>>>>>>>>>>>> 06_supabase_security.sql <<<<<<<<<<<<<<<<
-- =====================================================================
--  06_supabase_security.sql · SOLO PARA SUPABASE
--  (en un PostgreSQL local no existen los roles anon / authenticated)
--
--  Row Level Security (RLS):
--   * anon          = visitante sin sesión → solo LEE
--   * authenticated = docente con sesión   → lee y EDITA
--   * la auditoría solo la ven los docentes y nadie la escribe a mano
-- =====================================================================

DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['grupo','alumno','examen','alumno_examen','practica',
                             'alumno_practica','profesor','profesor_practica']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS lectura_%s ON %I', t, t);
        EXECUTE format('DROP POLICY IF EXISTS escritura_%s ON %I', t, t);
        EXECUTE format('CREATE POLICY lectura_%s ON %I FOR SELECT TO anon, authenticated USING (true)', t, t);
        EXECUTE format('CREATE POLICY escritura_%s ON %I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t, t);
    END LOOP;
END $$;

ALTER TABLE auditoria_notas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lectura_auditoria ON auditoria_notas;
CREATE POLICY lectura_auditoria ON auditoria_notas FOR SELECT TO authenticated USING (true);

-- Permisos de tabla (primera barrera; RLS decide fila por fila)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
REVOKE ALL ON auditoria_notas FROM anon;   -- el visitante ni siquiera puede consultarla (error 42501)
GRANT INSERT, UPDATE, DELETE ON grupo, alumno, examen, alumno_examen, practica,
      alumno_practica, profesor, profesor_practica TO authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- Tiempo real: la web recibe un aviso cuando cambia cualquiera de estas tablas
DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['alumno','alumno_examen','alumno_practica','grupo','examen','practica',
                             'profesor','profesor_practica']
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', t);
        END IF;
    END LOOP;
END $$;
