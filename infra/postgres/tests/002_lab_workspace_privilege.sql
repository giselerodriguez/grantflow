-- GF-CORE-08D1A: controles SQL independientes, sin estado durable de prueba.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '2s';

-- Matriz de los permisos de datos efectivamente observados en 08D1,
-- con la única reducción prevista (INSERT en workspace).
DO $$
DECLARE r text; t text; can_insert boolean; can_update boolean;
BEGIN
  IF current_database() <> 'grantflow_lab' OR current_user <> 'gf_admin' THEN
    RAISE EXCEPTION 'Instancia o rol de prueba incompatible';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM gf_lab.schema_migration WHERE version = 2) THEN
    RAISE EXCEPTION 'Falta migración 002';
  END IF;
  FOREACH r IN ARRAY ARRAY['gf_lab_reader', 'gf_lab_writer', 'gf_lab_runtime'] LOOP
    FOREACH t IN ARRAY ARRAY['workspace', 'origin', 'event_node', 'scenario',
      'scenario_step', 'scenario_view', 'request_receipt', 'schema_migration'] LOOP
      can_insert := r <> 'gf_lab_reader' AND t NOT IN ('workspace', 'schema_migration');
      can_update := r <> 'gf_lab_reader' AND t IN ('scenario', 'scenario_view');
      IF NOT has_table_privilege(r, 'gf_lab.' || t, 'SELECT')
         OR has_table_privilege(r, 'gf_lab.' || t, 'INSERT') <> can_insert
         OR has_any_column_privilege(r, 'gf_lab.' || t, 'INSERT') <> can_insert
         OR has_any_column_privilege(r, 'gf_lab.' || t, 'UPDATE') <> can_update
         OR has_table_privilege(r, 'gf_lab.' || t, 'DELETE')
         OR has_table_privilege(r, 'gf_lab.' || t, 'TRUNCATE')
         OR has_table_privilege(r, 'gf_lab.' || t, 'TRIGGER') THEN
        RAISE EXCEPTION 'Matriz inesperada: %, %', r, t;
      END IF;
    END LOOP;
  END LOOP;
END $$;
\echo PASS 01 matriz efectiva de privilegios de datos

-- Identificadores sintéticos fijos; si ya existen, fallar y revertir.
INSERT INTO gf_lab.workspace (workspace_id, label)
VALUES ('c4d10000-0000-4000-8000-000000000001', 'GF-CORE-08D1A fixture');

SET LOCAL ROLE gf_lab_writer;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM gf_lab.workspace
    WHERE workspace_id = 'c4d10000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'El escritor no puede leer workspace aprovisionado';
  END IF;
  BEGIN
    INSERT INTO gf_lab.workspace (workspace_id, label)
    VALUES ('c4d10000-0000-4000-8000-000000000002', 'No permitido');
    RAISE EXCEPTION 'El escritor pudo aprovisionar workspace';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  -- Prueba estructural de escritura aún permitida, no acuse económico válido.
  INSERT INTO gf_lab.request_receipt
    (workspace_id, principal_id, request_key, request_digest, action, outcome, response)
  VALUES ('c4d10000-0000-4000-8000-000000000001', 'fixture',
    'c4d10000-0000-4000-8000-000000000003', repeat('a',64), 'create', 'Rejected',
    convert_to('{}', 'UTF8'));
END $$;
RESET ROLE;
\echo PASS 02 escritor no aprovisiona workspace y conserva escritura permitida

SET LOCAL ROLE gf_lab_reader;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM gf_lab.workspace
    WHERE workspace_id = 'c4d10000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'El lector no puede leer workspace aprovisionado';
  END IF;
  BEGIN
    INSERT INTO gf_lab.workspace (workspace_id, label)
    VALUES ('c4d10000-0000-4000-8000-000000000002', 'No permitido');
    RAISE EXCEPTION 'El lector pudo aprovisionar workspace';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
\echo PASS 03 lector conserva lectura y no aprovisiona workspace

SET LOCAL ROLE gf_lab_runtime;
DO $$
BEGIN
  BEGIN
    INSERT INTO gf_lab.workspace (workspace_id, label)
    VALUES ('c4d10000-0000-4000-8000-000000000002', 'No permitido');
    RAISE EXCEPTION 'El runtime pudo aprovisionar workspace';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
\echo PASS 04 runtime no aprovisiona workspace

ROLLBACK;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM gf_lab.workspace WHERE workspace_id IN (
    'c4d10000-0000-4000-8000-000000000001', 'c4d10000-0000-4000-8000-000000000002'))
    OR EXISTS (SELECT 1 FROM gf_lab.request_receipt
      WHERE workspace_id = 'c4d10000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'Quedaron datos de prueba';
  END IF;
END $$;
\echo PASS 05 rollback sin datos de prueba
