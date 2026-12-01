-- =====================================================================
--  04_triggers.sql  ·  Automatizaciones dentro de la base
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Actualiza la fecha de modificación de una nota cada vez que cambia
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_marcar_actualizacion()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    NEW.actualizado_en := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notas_actualizado ON notas;
CREATE TRIGGER trg_notas_actualizado
BEFORE UPDATE ON notas
FOR EACH ROW
EXECUTE FUNCTION trg_fn_marcar_actualizacion();

-- ---------------------------------------------------------------------
-- 2) AUDITORÍA: guarda el antes y el después de cada cambio en notas
--    (INSERT, UPDATE y DELETE) en la tabla auditoria_notas, como JSON.
--    En la demo: cambiar una nota y mostrar el registro que quedó aquí.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_auditar_notas()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER            -- se ejecuta con permisos del dueño: el usuario web no escribe directo en auditoría
SET search_path = public AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO auditoria_notas (nota_id, operacion, valores_nuevos)
        VALUES (NEW.id, TG_OP, to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        -- Solo registra si de verdad cambió algún valor
        IF to_jsonb(OLD) - 'actualizado_en' IS DISTINCT FROM to_jsonb(NEW) - 'actualizado_en' THEN
            INSERT INTO auditoria_notas (nota_id, operacion, valores_anteriores, valores_nuevos)
            VALUES (NEW.id, TG_OP, to_jsonb(OLD), to_jsonb(NEW));
        END IF;
        RETURN NEW;
    ELSE -- DELETE
        INSERT INTO auditoria_notas (nota_id, operacion, valores_anteriores)
        VALUES (OLD.id, TG_OP, to_jsonb(OLD));
        RETURN OLD;
    END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_notas_auditoria ON notas;
CREATE TRIGGER trg_notas_auditoria
AFTER INSERT OR UPDATE OR DELETE ON notas
FOR EACH ROW
EXECUTE FUNCTION trg_fn_auditar_notas();
