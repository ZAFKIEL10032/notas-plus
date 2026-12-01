-- =====================================================================
--  06_supabase_security.sql  ·  SOLO PARA SUPABASE
--  (En un PostgreSQL local no existen los roles anon / authenticated:
--   este archivo se omite allí.)
--
--  Row Level Security (RLS): cada fila se protege con políticas.
--   * anon          = visitante sin sesión → solo puede LEER
--   * authenticated = usuario con sesión (docente/admin) → puede EDITAR
-- =====================================================================

ALTER TABLE carreras        ENABLE ROW LEVEL SECURITY;
ALTER TABLE estudiantes     ENABLE ROW LEVEL SECURITY;
ALTER TABLE materias        ENABLE ROW LEVEL SECURITY;
ALTER TABLE notas           ENABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria_notas ENABLE ROW LEVEL SECURITY;

-- Lectura pública (para que el dashboard se vea sin iniciar sesión)
CREATE POLICY lectura_carreras    ON carreras    FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY lectura_estudiantes ON estudiantes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY lectura_materias    ON materias    FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY lectura_notas       ON notas       FOR SELECT TO anon, authenticated USING (true);

-- Escritura solo con sesión iniciada
CREATE POLICY escritura_carreras    ON carreras    FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY escritura_estudiantes ON estudiantes FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY escritura_materias    ON materias    FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY escritura_notas       ON notas       FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- La auditoría solo la ven usuarios con sesión; nadie la escribe a mano (lo hace el trigger)
CREATE POLICY lectura_auditoria ON auditoria_notas FOR SELECT TO authenticated USING (true);

-- Permitir llamar a las funciones estadísticas desde la web (supabase.rpc)
GRANT EXECUTE ON FUNCTION fn_regresion(TEXT, INT)        TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_predecir(NUMERIC, TEXT, INT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_boxplot(INT)                 TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_histograma(INT, INT)         TO anon, authenticated;
GRANT EXECUTE ON FUNCTION fn_ficha_estudiante(INT)        TO anon, authenticated;

-- Cambios en vivo: la web recibe un aviso cada vez que cambia una nota
ALTER PUBLICATION supabase_realtime ADD TABLE notas, estudiantes;
