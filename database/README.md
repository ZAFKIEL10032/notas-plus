# Base de datos — Gestión de Exámenes

Modelo basado en la estructura que definió el grupo (`_estructura_original_del_grupo.sql`), corregido y ampliado para PostgreSQL/Supabase. El modelo provisional anterior quedó guardado en `_modelo_provisional/` solo como referencia.

## 1. La idea antes del código

Piensa la base como el **registro de evaluaciones de una materia**:

- Los **alumnos** pertenecen a un **grupo** (paralelo A, B, C, D) que tiene un **cupo**.
- Rinden **exámenes**: cada nota va en `alumno_examen`.
- Hacen **prácticas**, que pueden **repetir** en otra fecha: cada intento va en `alumno_practica`. Cada práctica tiene dificultad y modalidad.
- Los **profesores** diseñan las prácticas (`profesor_practica`).
- Un **trigger** vigila el cupo, otro registra cada cambio de nota en la **auditoría**.
- Las **vistas** y **funciones** calculan promedios, nota final, distribución, comparaciones y regresión.

## 2. Reglas de negocio (decididas para el proyecto)

| Regla | Dónde está | Cómo cambiarla |
| --- | --- | --- |
| Se aprueba con **51** | vistas y funciones | buscar `51` en `02_views.sql` y `03_functions.sql` |
| Si repite una práctica, cuenta el **mejor intento** | `v_mejor_practica` | cambiar `MAX(nota)` por la regla que se decida |
| **Nota final = 60 % exámenes + 40 % prácticas** (si falta una de las dos, vale la otra) | `v_resumen_alumno` | cambiar `0.6` y `0.4` |
| El grupo no puede superar su **cupo** | trigger `trg_alumno_cupo` | ajustar el cupo en la tabla `grupo` |

## 3. Cambios respecto a la estructura del grupo

| # | Estructura original | Ahora | Por qué |
| --- | --- | --- | --- |
| 1 | `create database` / `use` | (se quitaron) | `use` no existe en PostgreSQL; en Supabase la base ya existe |
| 2 | `Id_Grupo`, `Fecha_Diseño`… | `id_grupo`, `fecha_diseno`… | PostgreSQL pasa los nombres a minúsculas; la ñ da problemas en JavaScript |
| 3 | `Grupo.Cantidad_Alumnos` | `grupo.cupo` + vista `v_grupos.cantidad_alumnos` | era un **dato derivado**: ahora se calcula y nunca queda desactualizado |
| 4 | `Grado_Dificultad` opcional | `NOT NULL` | toda práctica debe tener dificultad |
| 5 | sin reglas de borrado | `ON DELETE CASCADE / RESTRICT` explícitos | al borrar un alumno se borran sus notas; no se puede borrar un grupo con alumnos ni un examen con notas |
| 6 | — | `CHECK` en CI (solo números), teléfono (7–8 dígitos), paralelo (una letra) | más validación en la base |
| 7 | — | `actualizado_en` + tabla `auditoria_notas` | historial de cambios para la defensa |

## 4. Modelo entidad-relación

```mermaid
erDiagram
    GRUPO ||--o{ ALUMNO : "tiene"
    ALUMNO ||--o{ ALUMNO_EXAMEN : "rinde"
    EXAMEN ||--o{ ALUMNO_EXAMEN : "se califica en"
    ALUMNO ||--o{ ALUMNO_PRACTICA : "realiza"
    PRACTICA ||--o{ ALUMNO_PRACTICA : "se califica en"
    PROFESOR ||--o{ PROFESOR_PRACTICA : "diseña"
    PRACTICA ||--o{ PROFESOR_PRACTICA : "es diseñada por"

    GRUPO { varchar id_grupo PK
            char paralelo UK
            int cupo }
    ALUMNO { varchar matricula PK
             varchar nombre
             varchar ci UK
             varchar id_grupo FK }
    EXAMEN { varchar nro_examen PK
             int nro_preguntas
             date fecha }
    ALUMNO_EXAMEN { varchar matricula PK,FK
                    varchar nro_examen PK,FK
                    numeric nota }
    PRACTICA { varchar cod_practica PK
               varchar titulo
               varchar grado_dificultad
               varchar modalidad }
    ALUMNO_PRACTICA { varchar matricula PK,FK
                      varchar cod_practica PK,FK
                      date fecha PK
                      numeric nota }
    PROFESOR { varchar dni PK
               varchar nombre
               varchar telefono }
    PROFESOR_PRACTICA { varchar dni PK,FK
                        varchar cod_practica PK,FK
                        date fecha_diseno }
```

## 5. Archivos

| Archivo | Contenido |
| --- | --- |
| `01_schema.sql` | 8 tablas del grupo + auditoría, claves, CHECK, ON DELETE, índices |
| `02_views.sql` | 12 vistas: mejor intento, resumen por alumno (nota final), grupos, detalle, por examen, por práctica, dificultad × modalidad, KPIs, frecuencias, correlaciones, profesores |
| `03_functions.sql` | `fn_notas`, `fn_kpis`, `fn_resumen_examen`, `fn_resumen_grupo`, `fn_histograma`, `fn_boxplot`, `fn_regresion`, `fn_predecir`, `fn_ficha_alumno` |
| `04_triggers.sql` | control de cupo, fecha de modificación, auditoría de exámenes y prácticas |
| `05_seed.sql` | 4 grupos, 160 alumnos, 4 exámenes, 8 prácticas, 4 profesores, ~620 notas de examen y ~1.000 de prácticas (simuladas, reproducibles) |
| `06_supabase_security.sql` | RLS: sin sesión solo lectura; docentes editan; tiempo real |
| `00_instalar_todo_supabase.sql` | todo lo anterior en un solo archivo |

## 6. Qué se puede analizar

- **¿Practicar sirve?** Regresión `promedio de exámenes ~ promedio de prácticas` (r ≈ 0,72 con los datos de prueba).
- **¿Hacer más prácticas ayuda?** Regresión con `practicas_realizadas`; **¿repetir indica dificultad?** con `intentos_extra`.
- **Dificultad y modalidad:** las difíciles promedian ~54 y las fáciles ~67; las grupales rinden más que las individuales.
- **Exámenes:** el de 40 preguntas tiene la media más baja.
- **Paralelos:** comparación de A, B, C y D.

## 7. Cómo instalar

**Supabase:** SQL Editor → pegar `00_instalar_todo_supabase.sql` → Run. Borra las tablas del modelo provisional, si existen, y crea todo de nuevo.

**PostgreSQL local:**
```bash
createdb examenes
psql -d examenes -f 01_schema.sql -f 02_views.sql -f 03_functions.sql -f 04_triggers.sql -f 05_seed.sql
```

## 8. Conceptos clave

- **Dato derivado:** valor que se puede calcular con otros datos de la base (como la cantidad de alumnos de un grupo). Guardarlo aparte permite que quede desactualizado; por eso se calcula en una vista.
- **Clave primaria compuesta:** clave formada por varias columnas que juntas identifican una fila (en `alumno_practica`: matrícula + práctica + fecha, lo que permite varios intentos).
- **ON DELETE CASCADE / RESTRICT:** qué hace la base al borrar una fila referenciada: borrar también las filas que dependen de ella (CASCADE) o impedir el borrado (RESTRICT).
- **Trigger:** función que la base ejecuta sola ante un INSERT, UPDATE o DELETE; aquí controla el cupo y registra la auditoría.
- **Regresión lineal simple:** recta que mejor describe cómo cambia una variable (promedio de exámenes) según otra (promedio de prácticas); R² indica qué parte de la variación explica.
