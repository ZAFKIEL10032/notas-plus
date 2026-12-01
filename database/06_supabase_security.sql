-- =====================================================================
--  06_supabase_security.sql · SOLO PARA SUPABASE
--  (en un PostgreSQL local no existen los roles anon / authenticated)
--
--  Row Level Security (RLS):
--   * anon          = visitante sin sesión → solo LEE
--   * authenticated = docente con sesión   → lee y EDITA
--   * la auditoría solo la ven los docentes y nadie la escribe a mano
-- =====================================================================

DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['grupo','alumno','examen','alumno_examen','practica',
                             'alumno_practica','profesor','profesor_practica']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS lectura_%s ON %I', t, t);
        EXECUTE format('DROP POLICY IF EXISTS escritura_%s ON %I', t, t);
        EXECUTE format('CREATE POLICY lectura_%s ON %I FOR SELECT TO anon, authenticated USING (true)', t, t);
        EXECUTE format('CREATE POLICY escritura_%s ON %I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t, t);
    END LOOP;
END $$;

ALTER TABLE auditoria_notas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lectura_auditoria ON auditoria_notas;
CREATE POLICY lectura_auditoria ON auditoria_notas FOR SELECT TO authenticated USING (true);

-- Permisos de tabla (primera barrera; RLS decide fila por fila)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
REVOKE ALL ON auditoria_notas FROM anon;   -- el visitante ni siquiera puede consultarla (error 42501)
GRANT INSERT, UPDATE, DELETE ON grupo, alumno, examen, alumno_examen, practica,
      alumno_practica, profesor, profesor_practica TO authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- Tiempo real: la web recibe un aviso cuando cambia cualquiera de estas tablas
DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['alumno','alumno_examen','alumno_practica','grupo','examen','practica',
                             'profesor','profesor_practica']
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', t);
        END IF;
    END LOOP;
END $$;
