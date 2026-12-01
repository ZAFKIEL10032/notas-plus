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
