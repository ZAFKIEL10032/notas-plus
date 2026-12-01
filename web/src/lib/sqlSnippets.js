// SQL que hay detrás de cada gráfico (resumen de database/02_views.sql, 03_functions.sql y 04_triggers.sql).
// Se muestra con el botón "Ver SQL" para demostrar que los números salen de la base.
export const SQL = {
  mejorPractica: {
    titulo: 'Vista v_mejor_practica',
    llamada: "supabase.from('v_mejor_practica').select('*')",
    codigo: `-- Una práctica se puede repetir (otra fecha = otro intento).
-- Para la nota cuenta el MEJOR intento.
SELECT matricula,
       cod_practica,
       MAX(nota) AS nota,
       COUNT(*)  AS intentos
FROM alumno_practica
GROUP BY matricula, cod_practica;`,
  },
  resumenAlumno: {
    titulo: 'Vista v_resumen_alumno (nota final)',
    llamada: "supabase.from('v_resumen_alumno').select('*')",
    codigo: `WITH ex AS (SELECT matricula, COUNT(*) AS n_examenes, AVG(nota) AS prom
            FROM alumno_examen GROUP BY matricula),
     pr AS (SELECT matricula, COUNT(*) AS n_practicas, AVG(nota) AS prom,
                   SUM(intentos) AS intentos
            FROM v_mejor_practica GROUP BY matricula)
SELECT a.matricula, a.nombre, a.id_grupo,
       ROUND(ex.prom, 2) AS promedio_examenes,
       ROUND(pr.prom, 2) AS promedio_practicas,
       -- 60 % exámenes + 40 % prácticas (si falta uno, cuenta el otro)
       ROUND(CASE WHEN ex.prom IS NOT NULL AND pr.prom IS NOT NULL
                  THEN 0.6 * ex.prom + 0.4 * pr.prom
                  ELSE COALESCE(ex.prom, pr.prom) END, 2) AS nota_final
FROM alumno a
LEFT JOIN ex ON ex.matricula = a.matricula
LEFT JOIN pr ON pr.matricula = a.matricula;
-- + columna estado: Aprobado (≥ 51) / Reprobado / Sin notas`,
  },
  notas: {
    titulo: 'Función fn_notas(grupo, fuente, dificultad)',
    llamada: "usada por fn_kpis, fn_histograma, fn_boxplot…",
    codigo: `-- Devuelve "las notas a analizar" según la fuente elegida.
-- Todas las demás funciones estadísticas parten de aquí.
SELECT matricula, nota_final FROM v_resumen_alumno
 WHERE p_fuente = 'final' AND nota_final IS NOT NULL
   AND (p_grupo IS NULL OR id_grupo = p_grupo)
UNION ALL
SELECT ae.matricula, ae.nota FROM alumno_examen ae
  JOIN alumno a ON a.matricula = ae.matricula
 WHERE p_fuente = 'examenes' AND (p_grupo IS NULL OR a.id_grupo = p_grupo)
UNION ALL
SELECT m.matricula, m.nota FROM v_mejor_practica m
  JOIN alumno a   ON a.matricula = m.matricula
  JOIN practica p ON p.cod_practica = m.cod_practica
 WHERE p_fuente = 'practicas' AND (p_grupo IS NULL OR a.id_grupo = p_grupo)
   AND (p_dificultad IS NULL OR p.grado_dificultad = p_dificultad);`,
  },
  kpis: {
    titulo: 'Función fn_kpis(grupo, fuente)',
    llamada: "supabase.rpc('fn_kpis', { p_grupo, p_fuente })",
    codigo: `SELECT COUNT(*)                                        AS total_registros,
       ROUND(AVG(y), 2)                                AS promedio,
       ROUND(PERCENTILE_CONT(0.5)
             WITHIN GROUP (ORDER BY y)::NUMERIC, 2)    AS mediana,
       ROUND(STDDEV_SAMP(y), 2)                        AS desviacion,
       ROUND(100.0 * COUNT(*) FILTER (WHERE y >= 51)
             / NULLIF(COUNT(*), 0), 1)                 AS pct_aprobados,
       MIN(y) AS minimo, MAX(y) AS maximo
FROM fn_notas(p_grupo, p_fuente);`,
  },
  resumenExamen: {
    titulo: 'Función fn_resumen_examen(grupo)',
    llamada: "supabase.rpc('fn_resumen_examen', { p_grupo })",
    codigo: `SELECT e.nro_examen, e.fecha, e.nro_preguntas,
       COUNT(x.nota)              AS n,
       ROUND(AVG(x.nota), 2)      AS media,
       ROUND(100.0 * COUNT(*) FILTER (WHERE x.nota >= 51)
             / NULLIF(COUNT(x.nota), 0), 1) AS pct_aprobados
FROM examen e
LEFT JOIN (SELECT ae.* FROM alumno_examen ae
           JOIN alumno a ON a.matricula = ae.matricula
           WHERE p_grupo IS NULL OR a.id_grupo = p_grupo) x
       ON x.nro_examen = e.nro_examen
GROUP BY e.nro_examen, e.fecha, e.nro_preguntas
ORDER BY e.fecha;`,
  },
  resumenGrupo: {
    titulo: 'Función fn_resumen_grupo(fuente)',
    llamada: "supabase.rpc('fn_resumen_grupo', { p_fuente })",
    codigo: `-- LATERAL: para cada grupo se llama a fn_notas con ese grupo
SELECT g.id_grupo, g.paralelo,
       COUNT(d.y)            AS n,
       ROUND(AVG(d.y), 2)    AS media,
       ROUND(100.0 * COUNT(*) FILTER (WHERE d.y >= 51)
             / NULLIF(COUNT(d.y), 0), 1) AS pct_aprobados
FROM grupo g
LEFT JOIN LATERAL fn_notas(g.id_grupo, p_fuente) d ON TRUE
GROUP BY g.id_grupo, g.paralelo
ORDER BY g.paralelo;`,
  },
  grupos: {
    titulo: 'Vista v_grupos (cupo y ocupación)',
    llamada: "supabase.from('v_grupos').select('*')",
    codigo: `-- La cantidad de alumnos NO se guarda: se cuenta (dato derivado).
-- Así nunca queda desactualizada. El cupo lo controla un trigger.
SELECT g.id_grupo, g.paralelo, g.cupo,
       COUNT(r.matricula)                               AS cantidad_alumnos,
       ROUND(100.0 * COUNT(r.matricula) / g.cupo, 1)    AS ocupacion_pct,
       ROUND(AVG(r.nota_final), 2)                      AS promedio_final,
       ROUND(100.0 * COUNT(*) FILTER (WHERE r.estado = 'Aprobado')
             / NULLIF(COUNT(r.nota_final), 0), 1)       AS pct_aprobados
FROM grupo g
LEFT JOIN v_resumen_alumno r ON r.id_grupo = g.id_grupo
GROUP BY g.id_grupo, g.paralelo, g.cupo
ORDER BY g.paralelo;`,
  },
  resumenPractica: {
    titulo: 'Vista v_resumen_practica',
    llamada: "supabase.from('v_resumen_practica').select('*')",
    codigo: `SELECT p.cod_practica, p.titulo, p.grado_dificultad, p.modalidad,
       COUNT(m.nota)                    AS n,
       ROUND(AVG(m.nota), 2)            AS media,
       SUM(m.intentos - 1)              AS repeticiones,
       (SELECT STRING_AGG(pr.nombre, ', ' ORDER BY pr.nombre)
          FROM profesor_practica pp
          JOIN profesor pr ON pr.dni = pp.dni
         WHERE pp.cod_practica = p.cod_practica) AS disenada_por
FROM practica p
LEFT JOIN v_mejor_practica m ON m.cod_practica = p.cod_practica
GROUP BY p.cod_practica, p.titulo, p.grado_dificultad, p.modalidad;`,
  },
  dificultadModalidad: {
    titulo: 'Vista v_resumen_dificultad_modalidad',
    llamada: "supabase.from('v_resumen_dificultad_modalidad').select('*')",
    codigo: `-- ¿Las prácticas difíciles bajan la nota? ¿Rinden mejor en grupo?
SELECT p.grado_dificultad, p.modalidad,
       COUNT(*)                 AS n,
       ROUND(AVG(m.nota), 2)    AS media,
       ROUND(STDDEV_SAMP(m.nota), 2) AS desviacion
FROM v_mejor_practica m
JOIN practica p ON p.cod_practica = m.cod_practica
GROUP BY p.grado_dificultad, p.modalidad;`,
  },
  frecuencias: {
    titulo: 'Vista v_frecuencias',
    llamada: "supabase.from('v_frecuencias').select('*')",
    codigo: `-- Tabla de frecuencias de la nota final con acumuladas (funciones de ventana)
WITH clases AS (SELECT g AS clase, (g - 1) * 10 AS li, g * 10 AS ls
                FROM generate_series(1, 10) AS g),
     conteo AS (SELECT LEAST(WIDTH_BUCKET(nota_final, 0, 100, 10), 10) AS clase,
                       COUNT(*) AS fi
                FROM v_resumen_alumno WHERE nota_final IS NOT NULL GROUP BY 1)
SELECT cl.clase, COALESCE(co.fi, 0)                        AS fi,
       SUM(COALESCE(co.fi, 0)) OVER (ORDER BY cl.clase)    AS "Fi",   -- acumulada
       ROUND(SUM(COALESCE(co.fi, 0)) OVER (ORDER BY cl.clase)::NUMERIC
             / SUM(COALESCE(co.fi, 0)) OVER (), 4)         AS "Hi"
FROM clases cl LEFT JOIN conteo co USING (clase)
ORDER BY cl.clase;`,
  },
  histograma: {
    titulo: 'Función fn_histograma(grupo, ancho, fuente)',
    llamada: "supabase.rpc('fn_histograma', { p_grupo, p_ancho: 10, p_fuente })",
    codigo: `WITH clases AS (
  SELECT g * p_ancho AS li, LEAST((g + 1) * p_ancho, 100) AS ls
  FROM generate_series(0, CEIL(100.0 / p_ancho)::INT - 1) AS g
),
datos AS (SELECT y FROM fn_notas(p_grupo, p_fuente))
SELECT '[' || c.li || ', ' || c.ls || ')' AS intervalo, c.li, c.ls,
       COUNT(d.y) AS fi
FROM clases c
LEFT JOIN datos d ON d.y >= c.li AND (d.y < c.ls OR (c.ls = 100 AND d.y <= 100))
GROUP BY c.li, c.ls ORDER BY c.li;`,
  },
  boxplot: {
    titulo: 'Función fn_boxplot(grupo, fuente, dificultad)',
    llamada: "supabase.rpc('fn_boxplot', { p_grupo, p_fuente, p_dificultad })",
    codigo: `WITH datos AS (SELECT y FROM fn_notas(p_grupo, p_fuente, p_dificultad)),
c AS (SELECT MIN(y) AS minimo,
             PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY y) AS q1,
             PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY y) AS mediana,
             PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY y) AS q3,
             MAX(y) AS maximo
      FROM datos)
SELECT *, q3 - q1                    AS ric,
       q1 - 1.5 * (q3 - q1)          AS limite_inf,   -- límites de Tukey
       q3 + 1.5 * (q3 - q1)          AS limite_sup
FROM c;
-- atípicos = notas fuera de [limite_inf, limite_sup]`,
  },
  correlaciones: {
    titulo: 'Vista v_correlaciones',
    llamada: "supabase.from('v_correlaciones').select('*')",
    codigo: `-- Pearson entre cada par de variables (5 × 5 = 25 combinaciones).
-- Cada alumno se "despliega" en filas (variable, valor) con LATERAL VALUES.
SELECT x.variable_x, y.variable_y,
       ROUND(CORR(x.valor, y.valor)::NUMERIC, 4) AS r
FROM v_resumen_alumno v
CROSS JOIN LATERAL (VALUES
  ('promedio_examenes',  v.promedio_examenes::FLOAT8),
  ('promedio_practicas', v.promedio_practicas::FLOAT8),
  ('nota_final',         v.nota_final::FLOAT8),
  ('practicas_realizadas', v.practicas_realizadas::FLOAT8),
  ('intentos_extra',     v.intentos_extra::FLOAT8)) AS x(variable_x, valor)
CROSS JOIN LATERAL (VALUES ... las mismas 5 ...) AS y(variable_y, valor)
GROUP BY x.variable_x, y.variable_y;`,
  },
  regresion: {
    titulo: 'Función fn_regresion(variable, grupo)',
    llamada: "supabase.rpc('fn_regresion', { p_variable: 'promedio_practicas', p_grupo })",
    codigo: `-- y = promedio de exámenes · x = variable de las prácticas
SELECT REGR_COUNT(y, x)                 AS n,
       ROUND(REGR_SLOPE(y, x)::NUMERIC, 4)     AS pendiente,   -- b
       ROUND(REGR_INTERCEPT(y, x)::NUMERIC, 4) AS intercepto,  -- a
       ROUND(CORR(y, x)::NUMERIC, 4)           AS r,
       ROUND(REGR_R2(y, x)::NUMERIC, 4)        AS r2,
       -- error estándar de la estimación: raíz(SCE / (n − 2))
       ROUND(SQRT((REGR_SYY(y, x) - REGR_SXY(y, x)^2 / REGR_SXX(y, x))
                  / (REGR_COUNT(y, x) - 2))::NUMERIC, 4) AS error_estandar
FROM (SELECT promedio_practicas AS x, promedio_examenes AS y
      FROM v_resumen_alumno
      WHERE promedio_examenes IS NOT NULL AND promedio_practicas IS NOT NULL) d;`,
  },
  predecir: {
    titulo: 'Función fn_predecir(x, variable, grupo)',
    llamada: "supabase.rpc('fn_predecir', { p_x: 70, p_variable, p_grupo })",
    codigo: `-- ŷ = a + b·x, recortada al rango 0–100
SELECT ROUND(GREATEST(0, LEAST(100, intercepto + pendiente * p_x)), 2)
FROM fn_regresion(p_variable, p_grupo);`,
  },
  ficha: {
    titulo: 'Función fn_ficha_alumno(matrícula)',
    llamada: "supabase.rpc('fn_ficha_alumno', { p_matricula })",
    codigo: `SELECT 'Examen', ae.nro_examen, e.fecha, ae.nota,
       re.media AS promedio_curso, ROUND(ae.nota - re.media, 2) AS diferencia
FROM alumno_examen ae
JOIN examen e            ON e.nro_examen = ae.nro_examen
JOIN v_resumen_examen re ON re.nro_examen = ae.nro_examen
WHERE ae.matricula = p_matricula
UNION ALL
SELECT 'Práctica', m.cod_practica, NULL, m.nota,
       rp.media, ROUND(m.nota - rp.media, 2)
FROM v_mejor_practica m
JOIN v_resumen_practica rp ON rp.cod_practica = m.cod_practica
WHERE m.matricula = p_matricula;`,
  },
  cupo: {
    titulo: 'Trigger trg_alumno_cupo',
    llamada: 'se ejecuta solo al insertar o cambiar de grupo a un alumno',
    codigo: `CREATE FUNCTION trg_fn_validar_cupo() RETURNS TRIGGER AS $$
DECLARE v_cupo INT; v_inscritos INT;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.id_grupo = OLD.id_grupo THEN RETURN NEW; END IF;
  SELECT cupo INTO v_cupo FROM grupo WHERE id_grupo = NEW.id_grupo FOR UPDATE;
  SELECT COUNT(*) INTO v_inscritos FROM alumno WHERE id_grupo = NEW.id_grupo;
  IF v_inscritos >= v_cupo THEN
    RAISE EXCEPTION 'El grupo % está lleno (cupo de % alumnos)', NEW.id_grupo, v_cupo
          USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_alumno_cupo
BEFORE INSERT OR UPDATE OF id_grupo ON alumno
FOR EACH ROW EXECUTE FUNCTION trg_fn_validar_cupo();`,
  },
  auditoria: {
    titulo: 'Trigger de auditoría (alumno_examen y alumno_practica)',
    llamada: "supabase.from('auditoria_notas').select('*')",
    codigo: `-- Una sola función para las dos tablas de notas:
-- TG_TABLE_NAME dice cuál de las dos disparó el evento.
CREATE FUNCTION trg_fn_auditar_notas() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE fila RECORD := COALESCE(NEW, OLD);
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.nota IS NOT DISTINCT FROM NEW.nota
     AND to_jsonb(OLD) - 'actualizado_en' = to_jsonb(NEW) - 'actualizado_en' THEN
    RETURN NEW;                        -- no cambió nada real: no se registra
  END IF;
  INSERT INTO auditoria_notas (tabla, matricula, operacion,
                               nota_anterior, nota_nueva,
                               valores_anteriores, valores_nuevos)
  VALUES (TG_TABLE_NAME, fila.matricula, TG_OP,
          CASE WHEN TG_OP <> 'INSERT' THEN OLD.nota END,
          CASE WHEN TG_OP <> 'DELETE' THEN NEW.nota END,
          CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
          CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END);
  RETURN COALESCE(NEW, OLD);
END; $$;

CREATE TRIGGER trg_examen_auditoria
AFTER INSERT OR UPDATE OR DELETE ON alumno_examen
FOR EACH ROW EXECUTE FUNCTION trg_fn_auditar_notas();`,
  },
}
