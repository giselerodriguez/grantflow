-- GF-CORE-08D1C1: estado de autorización institucional, no autenticación.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '2s';
SELECT pg_advisory_xact_lock(808001);
DO $$
BEGIN
  IF current_database() <> 'grantflow_lab' OR current_user <> 'gf_admin' THEN
    RAISE EXCEPTION 'Instancia o rol incompatible';
  END IF;
  IF (SELECT count(*) FROM gf_lab.schema_migration) <> 2 OR NOT EXISTS (
    SELECT 1 FROM gf_lab.schema_migration WHERE version=1 AND sha256='2721602d00628a95c9a68784e89002efd39e03c79a0765bffa505cd4539bf7fc'
  ) OR NOT EXISTS (
    SELECT 1 FROM gf_lab.schema_migration WHERE version=2 AND sha256='8cd3c16383f3fb4eb7ac982f42c0c6c2b0e33d02541ec149a65500953e1e87c4'
  ) THEN RAISE EXCEPTION 'Se requieren migraciones 001 y 002 esperadas'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('gf_lab_runtime','gf_lab_reader','gf_lab_writer') AND (rolsuper OR rolbypassrls OR rolcreaterole))
    OR has_any_column_privilege('gf_lab_writer','gf_lab.workspace','INSERT')
    OR has_any_column_privilege('gf_lab_runtime','gf_lab.workspace','INSERT') THEN
    RAISE EXCEPTION 'Privilegios de partida incompatibles';
  END IF;
END $$;

CREATE ROLE gf_lab_auth_guard NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA gf_lab TO gf_lab_auth_guard;

CREATE TABLE gf_lab.auth_principal (
  principal_id gf_lab.lab_id PRIMARY KEY,
  active boolean NOT NULL DEFAULT false
);
CREATE TABLE gf_lab.auth_workspace_grant (
  workspace_id uuid NOT NULL REFERENCES gf_lab.workspace,
  principal_id gf_lab.lab_id NOT NULL REFERENCES gf_lab.auth_principal,
  active boolean NOT NULL DEFAULT false,
  can_read boolean NOT NULL DEFAULT false,
  can_simulate boolean NOT NULL DEFAULT false,
  can_retire boolean NOT NULL DEFAULT false,
  can_own_receipt boolean NOT NULL DEFAULT false,
  PRIMARY KEY (workspace_id,principal_id)
);
-- Búsqueda inversa para administración de un principal y FK, no ruta por fila.
CREATE INDEX auth_grant_principal_idx ON gf_lab.auth_workspace_grant (principal_id,workspace_id);
REVOKE ALL ON gf_lab.auth_principal,gf_lab.auth_workspace_grant FROM PUBLIC,gf_lab_runtime,gf_lab_reader,gf_lab_writer;
GRANT SELECT ON gf_lab.auth_principal,gf_lab.auth_workspace_grant TO gf_lab_auth_guard;
-- FOR SHARE requiere UPDATE en alguna columna. RLS impide actualizar filas.
GRANT UPDATE (active) ON gf_lab.auth_principal,gf_lab.auth_workspace_grant TO gf_lab_auth_guard;
ALTER TABLE gf_lab.auth_principal ENABLE ROW LEVEL SECURITY;
ALTER TABLE gf_lab.auth_principal FORCE ROW LEVEL SECURITY;
ALTER TABLE gf_lab.auth_workspace_grant ENABLE ROW LEVEL SECURITY;
ALTER TABLE gf_lab.auth_workspace_grant FORCE ROW LEVEL SECURITY;
CREATE POLICY guard_read ON gf_lab.auth_principal FOR SELECT TO gf_lab_auth_guard USING (true);
CREATE POLICY guard_lock ON gf_lab.auth_principal FOR UPDATE TO gf_lab_auth_guard USING (true) WITH CHECK (false);
CREATE POLICY guard_read ON gf_lab.auth_workspace_grant FOR SELECT TO gf_lab_auth_guard USING (true);
CREATE POLICY guard_lock ON gf_lab.auth_workspace_grant FOR UPDATE TO gf_lab_auth_guard USING (true) WITH CHECK (false);

-- Sólo para un contexto resuelto por servidor confiable; no autentica parámetros.
CREATE FUNCTION gf_lab.auth_check(p_workspace uuid,p_principal text,p_capability text)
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
        WHEN 'own-receipt' THEN g.can_own_receipt
        ELSE false END
  );
$$;
ALTER FUNCTION gf_lab.auth_check(uuid,text,text) OWNER TO gf_lab_auth_guard;
REVOKE ALL ON FUNCTION gf_lab.auth_check(uuid,text,text) FROM PUBLIC,gf_lab_runtime,gf_lab_writer,gf_lab_reader;
GRANT EXECUTE ON FUNCTION gf_lab.auth_check(uuid,text,text) TO gf_lab_reader,gf_lab_runtime;

-- Invocar sólo dentro de la transacción escritora definitiva, antes de otros locks.
-- FALSE implica rollback del llamador; TRUE no es una autorización reutilizable.
CREATE FUNCTION gf_lab.auth_lock_write(p_workspace uuid,p_principal text,p_capability text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_capability IS NULL OR p_capability COLLATE "C" NOT IN ('simulate','retire') THEN RETURN false; END IF;
  PERFORM 1 FROM gf_lab.auth_principal p
    WHERE p.principal_id=p_principal COLLATE "C" AND p.active FOR SHARE OF p;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM gf_lab.auth_workspace_grant g
    WHERE g.workspace_id=p_workspace AND g.principal_id=p_principal COLLATE "C" AND g.active
      AND g.can_read AND CASE p_capability COLLATE "C"
        WHEN 'simulate' THEN g.can_simulate WHEN 'retire' THEN g.can_retire ELSE false END
    FOR SHARE OF g;
  RETURN FOUND;
END;
$$;
ALTER FUNCTION gf_lab.auth_lock_write(uuid,text,text) OWNER TO gf_lab_auth_guard;
REVOKE ALL ON FUNCTION gf_lab.auth_lock_write(uuid,text,text) FROM PUBLIC,gf_lab_runtime,gf_lab_writer,gf_lab_reader;
GRANT EXECUTE ON FUNCTION gf_lab.auth_lock_write(uuid,text,text) TO gf_lab_runtime;

DO $$
DECLARE r text; t text;
BEGIN
  FOREACH r IN ARRAY ARRAY['gf_lab_reader','gf_lab_writer','gf_lab_runtime'] LOOP
    IF pg_has_role(r,'gf_lab_auth_guard','MEMBER') OR has_schema_privilege(r,'gf_lab','CREATE') THEN
      RAISE EXCEPTION 'Escalada de rol o esquema: %',r;
    END IF;
    FOREACH t IN ARRAY ARRAY['gf_lab.auth_principal','gf_lab.auth_workspace_grant'] LOOP
      IF has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE,REFERENCES') OR has_table_privilege(r,t,'DELETE,TRUNCATE,TRIGGER') THEN
        RAISE EXCEPTION 'Acceso directo a autoridad: % %',r,t;
      END IF;
    END LOOP;
    IF NOT has_function_privilege(r,'gf_lab.auth_check(uuid,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Falta acceso a guard: %',r; END IF;
  END LOOP;
  IF has_function_privilege('gf_lab_reader','gf_lab.auth_lock_write(uuid,text,text)','EXECUTE')
    OR NOT has_function_privilege('gf_lab_writer','gf_lab.auth_lock_write(uuid,text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Acceso incorrecto a guard de escritura';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid IN ('gf_lab.auth_check(uuid,text,text)'::regprocedure,'gf_lab.auth_lock_write(uuid,text,text)'::regprocedure)
      AND a.grantee=0 AND a.privilege_type='EXECUTE') THEN RAISE EXCEPTION 'EXECUTE PUBLIC'; END IF;
END $$;
INSERT INTO gf_lab.schema_migration (version,sha256) VALUES (3, :'migration_sha');
COMMIT;
\echo PASS migracion 003 aplicada
