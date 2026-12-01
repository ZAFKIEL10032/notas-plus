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
