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
