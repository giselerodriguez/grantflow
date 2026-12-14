-- GF-CORE-08D1C3C: defensa de ámbito en SQL bajo el modelo institucional A.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '2s';
SELECT pg_advisory_xact_lock(808001);
DO $$
DECLARE t text; r text; c record;
BEGIN
  IF current_database() <> 'grantflow_lab' OR current_user <> 'gf_admin' THEN
    RAISE EXCEPTION 'Instancia o rol incompatible';
  END IF;
  IF current_setting('server_version_num')::int < 170012 OR current_setting('server_version_num')::int >= 180000 THEN
    RAISE EXCEPTION 'Se requiere PostgreSQL 17.12 o posterior de la rama 17';
  END IF;
  IF (SELECT count(*) FROM gf_lab.schema_migration) <> 3 OR NOT EXISTS (
    SELECT 1 FROM gf_lab.schema_migration WHERE version=1 AND sha256='2721602d00628a95c9a68784e89002efd39e03c79a0765bffa505cd4539bf7fc'
  ) OR NOT EXISTS (
    SELECT 1 FROM gf_lab.schema_migration WHERE version=2 AND sha256='8cd3c16383f3fb4eb7ac982f42c0c6c2b0e33d02541ec149a65500953e1e87c4'
  ) OR NOT EXISTS (
    SELECT 1 FROM gf_lab.schema_migration WHERE version=3 AND sha256='6efb7f61d794ff43c11dd391a3c65aebc9ece8e8b8be52472793081671200714'
  ) THEN RAISE EXCEPTION 'Se requieren migraciones 001,002,003 esperadas'; END IF;
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('gf_lab_reader','gf_lab_writer','gf_lab_runtime')) <> 3
    OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('gf_lab_reader','gf_lab_writer','gf_lab_runtime') AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN
    RAISE EXCEPTION 'Roles operativos incompatibles';
  END IF;
  FOREACH t IN ARRAY ARRAY['workspace','origin','event_node','scenario','scenario_step','scenario_view','request_receipt'] LOOP
    SELECT relowner,relrowsecurity,relforcerowsecurity,oid INTO STRICT c FROM pg_class WHERE oid=format('gf_lab.%I',t)::regclass;
    IF c.relrowsecurity OR c.relforcerowsecurity OR EXISTS (SELECT 1 FROM pg_policy WHERE polrelid=c.oid) THEN
      RAISE EXCEPTION 'RLS previa inesperada: %',t;
    END IF;
    FOREACH r IN ARRAY ARRAY['gf_lab_reader','gf_lab_writer','gf_lab_runtime'] LOOP
      IF pg_has_role(r,c.relowner,'MEMBER') OR pg_has_role(r,'gf_lab_auth_guard','MEMBER') OR has_table_privilege(r,c.oid,'TRUNCATE,DELETE,TRIGGER') THEN
        RAISE EXCEPTION 'Privilegios incompatibles: % %',r,t;
      END IF;
    END LOOP;
  END LOOP;
  IF has_any_column_privilege('gf_lab_writer','gf_lab.workspace','INSERT') OR has_schema_privilege('gf_lab_writer','gf_lab','CREATE') OR has_schema_privilege('gf_lab_reader','gf_lab','CREATE') THEN
    RAISE EXCEPTION 'Privilegios de aprovisionamiento incompatibles';
  END IF;
END $$;

-- No acepta datos de la fila: las políticas lo invocan mediante sub-SELECT
-- no correlacionado. STABLE e invoker: no añade facultades ni autentica GUC.
-- El guard de escritura del repositorio sigue siendo obligatorio para locks.
CREATE FUNCTION gf_lab.rls_workspace(p_capabilities text[])
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  w text := current_setting('gf.workspace_id',true);
  p text := current_setting('gf.principal_id',true);
  cap text := current_setting('gf.capability',true);
  scope uuid;
BEGIN
  IF w IS NULL OR length(w) <> 36 OR w COLLATE "C" !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
    OR p IS NULL OR length(p) NOT BETWEEN 1 AND 128 OR p COLLATE "C" ~ '[^A-Za-z0-9._:-]'
    OR cap IS NULL OR NOT coalesce(cap = ANY(p_capabilities),false) THEN RETURN NULL; END IF;
  IF current_user = 'gf_lab_reader' THEN
    IF cap NOT IN ('read','own-receipt') THEN RETURN NULL; END IF;
  ELSIF current_user = 'gf_lab_writer' THEN
    IF cap NOT IN ('simulate','retire') THEN RETURN NULL; END IF;
  ELSE RETURN NULL;
  END IF;
  scope := w::uuid;
  IF gf_lab.auth_check(scope,p,cap) IS DISTINCT FROM true THEN RETURN NULL; END IF;
  RETURN scope;
END;
$$;
REVOKE ALL ON FUNCTION gf_lab.rls_workspace(text[]) FROM PUBLIC,gf_lab_reader,gf_lab_writer,gf_lab_runtime;
GRANT EXECUTE ON FUNCTION gf_lab.rls_workspace(text[]) TO gf_lab_reader,gf_lab_runtime;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['workspace','origin','event_node','scenario','scenario_step','scenario_view','request_receipt'] LOOP
    EXECUTE format('ALTER TABLE gf_lab.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE gf_lab.%I FORCE ROW LEVEL SECURITY',t);
    IF t <> 'request_receipt' THEN
      EXECUTE format('CREATE POLICY domain_read ON gf_lab.%I FOR SELECT TO gf_lab_reader,gf_lab_runtime USING (workspace_id = (SELECT gf_lab.rls_workspace(ARRAY[''read'',''simulate'',''retire'']::text[])))',t);
    END IF;
  END LOOP;
  FOREACH t IN ARRAY ARRAY['origin','event_node','scenario','scenario_step','scenario_view'] LOOP
    EXECUTE format('CREATE POLICY domain_insert ON gf_lab.%I FOR INSERT TO gf_lab_runtime WITH CHECK (workspace_id = (SELECT gf_lab.rls_workspace(ARRAY[''simulate'']::text[])))',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['scenario','scenario_view'] LOOP
    EXECUTE format('CREATE POLICY domain_update ON gf_lab.%I FOR UPDATE TO gf_lab_runtime USING (workspace_id = (SELECT gf_lab.rls_workspace(ARRAY[''simulate'',''retire'']::text[]))) WITH CHECK (workspace_id = (SELECT gf_lab.rls_workspace(ARRAY[''simulate'',''retire'']::text[])))',t);
  END LOOP;
END $$;
CREATE POLICY receipt_read ON gf_lab.request_receipt FOR SELECT TO gf_lab_reader,gf_lab_runtime
  USING (workspace_id = (SELECT gf_lab.rls_workspace(ARRAY['own-receipt','simulate','retire']::text[]))
    AND principal_id = (SELECT current_setting('gf.principal_id',true)) COLLATE "C");
CREATE POLICY receipt_insert ON gf_lab.request_receipt FOR INSERT TO gf_lab_runtime
  WITH CHECK (workspace_id = (SELECT gf_lab.rls_workspace(ARRAY['simulate','retire']::text[]))
    AND principal_id = (SELECT current_setting('gf.principal_id',true)) COLLATE "C"
    AND ((action='remove' AND (SELECT current_setting('gf.capability',true))='retire')
      OR (action<>'remove' AND (SELECT current_setting('gf.capability',true))='simulate')));
-- No hay políticas DELETE ni acceso de escritura a workspace. Los GRANT previos
-- siguen vigentes. Las restricciones de transición entre filas son trabajo D2.
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_lab' AND c.relname IN ('workspace','origin','event_node','scenario','scenario_step','scenario_view','request_receipt') AND c.relrowsecurity AND c.relforcerowsecurity) <> 7
    OR (SELECT count(*) FROM pg_policies WHERE schemaname='gf_lab' AND tablename IN ('workspace','origin','event_node','scenario','scenario_step','scenario_view','request_receipt')) <> 15 THEN
    RAISE EXCEPTION 'Cobertura RLS incompleta';
  END IF;
END $$;
INSERT INTO gf_lab.schema_migration (version,sha256) VALUES (4, :'migration_sha');
COMMIT;
\echo PASS migracion 004 aplicada
