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
