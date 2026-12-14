-- GF-CORE-08D1C4: privilegios residuales y contrato conservador de acuse completo.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '2s';
SELECT pg_advisory_xact_lock(808001);
DO $$
BEGIN
  IF current_database() <> 'grantflow_lab' OR current_user <> 'gf_admin' OR current_setting('server_version_num')::int NOT BETWEEN 170012 AND 179999 THEN
    RAISE EXCEPTION 'Instancia incompatible';
  END IF;
  IF (SELECT count(*) FROM gf_lab.schema_migration) <> 4 OR EXISTS (
    SELECT * FROM (VALUES
      (1,'2721602d00628a95c9a68784e89002efd39e03c79a0765bffa505cd4539bf7fc'),
      (2,'8cd3c16383f3fb4eb7ac982f42c0c6c2b0e33d02541ec149a65500953e1e87c4'),
      (3,'6efb7f61d794ff43c11dd391a3c65aebc9ece8e8b8be52472793081671200714'),
      (4,'3419eb31ced3a20e5530119e533e2a3b1543086bc3695edc937ba39c95de7e03')
    ) AS e(version,sha256) WHERE NOT EXISTS (SELECT 1 FROM gf_lab.schema_migration m WHERE m.version=e.version AND m.sha256=e.sha256 COLLATE "C")
  ) THEN RAISE EXCEPTION 'Se requieren migraciones 001 a 004 esperadas'; END IF;
  IF (SELECT count(*) FROM pg_auth_members WHERE roleid='gf_lab_runtime'::regrole AND member='gf_lab_writer'::regrole AND grantor='gf_admin'::regrole AND inherit_option AND NOT admin_option AND set_option) <> 1
    OR NOT pg_has_role('gf_lab_writer','gf_lab_runtime','USAGE') THEN RAISE EXCEPTION 'Membresia inesperada'; END IF;
  IF EXISTS (SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND usename IN ('gf_lab_reader','gf_lab_writer','gf_lab_runtime')) THEN
    RAISE EXCEPTION 'Cerrar pools operativos antes de migrar';
  END IF;
END $$;
REVOKE TEMPORARY ON DATABASE grantflow_lab FROM PUBLIC,gf_lab_reader,gf_lab_writer,gf_lab_runtime,gf_lab_auth_guard;
GRANT gf_lab_runtime TO gf_lab_writer WITH INHERIT TRUE, SET FALSE, ADMIN FALSE;

-- La respuesta completa de un acuse requiere lectura vigente ademas de own-receipt.
CREATE OR REPLACE FUNCTION gf_lab.auth_check(p_workspace uuid,p_principal text,p_capability text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM gf_lab.auth_workspace_grant g
    JOIN gf_lab.auth_principal p ON p.principal_id=g.principal_id
    WHERE g.workspace_id=p_workspace AND g.principal_id=p_principal COLLATE "C"
      AND g.active AND p.active AND CASE p_capability COLLATE "C"
        WHEN 'read' THEN g.can_read
        WHEN 'simulate' THEN g.can_read AND g.can_simulate
        WHEN 'retire' THEN g.can_read AND g.can_retire
        WHEN 'own-receipt' THEN g.can_read AND g.can_own_receipt
        ELSE false END
  );
$$;
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['gf_lab_reader','gf_lab_writer','gf_lab_runtime','gf_lab_auth_guard'] LOOP
    IF has_database_privilege(r,current_database(),'TEMP') OR has_database_privilege(r,current_database(),'CREATE') OR has_schema_privilege(r,'gf_lab','CREATE') OR has_schema_privilege(r,'public','CREATE') THEN
      RAISE EXCEPTION 'Privilegio residual: %',r;
    END IF;
  END LOOP;
  IF pg_has_role('gf_lab_writer','gf_lab_runtime','SET') OR NOT pg_has_role('gf_lab_writer','gf_lab_runtime','USAGE')
    OR pg_has_role('gf_lab_writer','gf_admin','MEMBER') OR pg_has_role('gf_lab_reader','gf_admin','MEMBER')
    OR pg_has_role('gf_lab_writer','gf_lab_auth_guard','MEMBER') OR pg_has_role('gf_lab_reader','gf_lab_auth_guard','MEMBER') THEN RAISE EXCEPTION 'Membresia residual'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='gf_lab.auth_check(uuid,text,text)'::regprocedure AND proowner='gf_lab_auth_guard'::regrole AND prosecdef AND provolatile='s') THEN RAISE EXCEPTION 'Guard incompatible'; END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p, LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.pronamespace='gf_lab'::regnamespace AND a.grantee=0 AND a.privilege_type='EXECUTE') THEN RAISE EXCEPTION 'EXECUTE PUBLIC inesperado'; END IF;
END $$;
INSERT INTO gf_lab.schema_migration(version,sha256) VALUES (5, :'migration_sha');
COMMIT;
\echo PASS migracion 005 aplicada
