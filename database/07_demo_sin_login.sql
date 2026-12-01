-- =====================================================================
--  07_demo_sin_login.sql  ·  SOLO MIENTRAS LA WEB NO TENGA LOGIN
--  Permite que cualquiera con la clave pública edite estudiantes y notas.
--  ESTADO: YA RETIRADO del proyecto "notas-plus" (30/11/2026), al activar el login.
--  Se conserva solo como referencia; no volver a ejecutar la primera parte.
-- =====================================================================
create policy demo_escritura_estudiantes on estudiantes for all to anon using (true) with check (true);
create policy demo_escritura_notas      on notas       for all to anon using (true) with check (true);
create policy demo_lectura_auditoria    on auditoria_notas for select to anon using (true);
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on estudiantes, notas to anon, authenticated;
grant usage on all sequences in schema public to anon, authenticated;

-- ---------------- QUITAR (ya ejecutado) ----------------
-- drop policy if exists demo_escritura_estudiantes on estudiantes;
-- drop policy if exists demo_escritura_notas on notas;
-- drop policy if exists demo_lectura_auditoria on auditoria_notas;
-- revoke insert, update, delete on estudiantes, notas from anon;
