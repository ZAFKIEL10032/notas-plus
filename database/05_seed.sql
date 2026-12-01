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
