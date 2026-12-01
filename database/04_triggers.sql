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
