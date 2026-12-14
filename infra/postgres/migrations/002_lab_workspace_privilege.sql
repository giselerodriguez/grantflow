-- GF-CORE-08D1A: sólo administración aprovisiona workspaces.
-- Ejecutar después de 001 y del aprovisionamiento de lector/escritor.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '2s';
SELECT pg_advisory_xact_lock(808001);

DO $$
BEGIN
  IF current_database() <> 'grantflow_lab' OR current_user <> 'gf_admin' THEN
    RAISE EXCEPTION 'Instancia o rol de migración incompatible';
  END IF;
  IF (SELECT count(*) FROM gf_lab.schema_migration) <> 1
     OR NOT EXISTS (
       SELECT 1 FROM gf_lab.schema_migration WHERE version = 1
         AND sha256 = '2721602d00628a95c9a68784e89002efd39e03c79a0765bffa505cd4539bf7fc'
     ) THEN
    RAISE EXCEPTION 'Se requiere exclusivamente la migración 001 esperada';
  END IF;
  IF NOT has_any_column_privilege('gf_lab_runtime', 'gf_lab.workspace', 'INSERT')
     OR NOT has_any_column_privilege('gf_lab_writer', 'gf_lab.workspace', 'INSERT')
     OR has_any_column_privilege('gf_lab_reader', 'gf_lab.workspace', 'INSERT') THEN
    RAISE EXCEPTION 'Privilegios de partida incompatibles; auditar antes de continuar';
  END IF;
END $$;

REVOKE INSERT ON TABLE gf_lab.workspace FROM gf_lab_runtime;

DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['gf_lab_runtime', 'gf_lab_writer', 'gf_lab_reader'] LOOP
    IF has_any_column_privilege(r, 'gf_lab.workspace', 'INSERT') THEN
      RAISE EXCEPTION 'Persisten privilegios INSERT en workspace para %', r;
    END IF;
    IF NOT has_table_privilege(r, 'gf_lab.workspace', 'SELECT') THEN
      RAISE EXCEPTION 'Se perdió SELECT en workspace para %', r;
    END IF;
  END LOOP;
END $$;

INSERT INTO gf_lab.schema_migration (version, sha256) VALUES (2, :'migration_sha');
COMMIT;
\echo PASS migracion 002 aplicada
