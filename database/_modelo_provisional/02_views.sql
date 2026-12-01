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
