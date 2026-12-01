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
