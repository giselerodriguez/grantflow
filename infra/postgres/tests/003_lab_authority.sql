\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog, pg_temp;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '2s';
-- IDs reservados para este fixture; colisiones abortan, nunca se reutilizan filas.
INSERT INTO gf_lab.workspace VALUES
 ('d1c10000-0000-4000-8000-000000000001','auth test A'),
 ('d1c10000-0000-4000-8000-000000000002','auth test B');
INSERT INTO gf_lab.auth_principal VALUES ('fixture:d1c1:alice',true),('fixture:d1c1:bob',true),('fixture:d1c1:disabled',false),('fixture:d1c1:default',DEFAULT),('fixture:d1c1:no-grant',true),('fixture:d1c1:default-grant',true);
INSERT INTO gf_lab.auth_workspace_grant VALUES
 ('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:alice',true,true,true,false,true),
 ('d1c10000-0000-4000-8000-000000000002','fixture:d1c1:alice',true,false,false,false,true),
 ('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:bob',true,true,false,true,false),
 ('d1c10000-0000-4000-8000-000000000002','fixture:d1c1:bob',true,false,true,true,false),
 ('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:disabled',true,true,true,true,true);
INSERT INTO gf_lab.auth_workspace_grant (workspace_id,principal_id) VALUES ('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:default'),('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:default-grant');
SET LOCAL ROLE gf_lab_reader;
DO $$
DECLARE a uuid:='d1c10000-0000-4000-8000-000000000001'; b uuid:='d1c10000-0000-4000-8000-000000000002';
BEGIN
  IF gf_lab.auth_check(a,'fixture:d1c1:alice','read') IS DISTINCT FROM true OR gf_lab.auth_check(a,'fixture:d1c1:alice','simulate') IS DISTINCT FROM true OR gf_lab.auth_check(a,'fixture:d1c1:alice','retire') IS DISTINCT FROM false OR gf_lab.auth_check(a,'fixture:d1c1:alice','own-receipt') IS DISTINCT FROM true THEN RAISE EXCEPTION 'matriz alice'; END IF;
  IF gf_lab.auth_check(b,'fixture:d1c1:alice','read') IS DISTINCT FROM false OR gf_lab.auth_check(b,'fixture:d1c1:alice','own-receipt') IS DISTINCT FROM true OR gf_lab.auth_check(a,'fixture:d1c1:bob','simulate') IS DISTINCT FROM false OR gf_lab.auth_check(a,'fixture:d1c1:bob','retire') IS DISTINCT FROM true OR gf_lab.auth_check(b,'fixture:d1c1:bob','simulate') IS DISTINCT FROM false OR gf_lab.auth_check(b,'fixture:d1c1:bob','retire') IS DISTINCT FROM false THEN RAISE EXCEPTION 'ambitos y capacidades'; END IF;
  IF gf_lab.auth_check(a,'fixture:d1c1:disabled','read') IS DISTINCT FROM false OR gf_lab.auth_check(a,'fixture:d1c1:default','read') IS DISTINCT FROM false OR gf_lab.auth_check(a,'fixture:d1c1:no-grant','read') IS DISTINCT FROM false OR gf_lab.auth_check(a,'fixture:d1c1:default-grant','read') IS DISTINCT FROM false OR gf_lab.auth_check(a,'missing','read') IS DISTINCT FROM false OR gf_lab.auth_check(a,NULL,'read') IS DISTINCT FROM false OR gf_lab.auth_check(NULL,'fixture:d1c1:alice','read') IS DISTINCT FROM false OR gf_lab.auth_check(a,'fixture:d1c1:alice',NULL) IS DISTINCT FROM false OR gf_lab.auth_check(a,'fixture:d1c1:alice','administer') IS DISTINCT FROM false OR gf_lab.auth_check(a,'fixture:d1c1:alice','READ') IS DISTINCT FROM false THEN RAISE EXCEPTION 'deny by default'; END IF;
END $$;
\echo PASS 01 capacidades explicitas y rechazo por defecto
DO $$ BEGIN
  BEGIN PERFORM gf_lab.auth_lock_write('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:alice','simulate'); RAISE EXCEPTION 'lector bloqueo autoridad'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM gf_lab.auth_principal; RAISE EXCEPTION 'lector acceso directo'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
\echo PASS 02 lector sin acceso directo ni guard de escritura
RESET ROLE;
SET LOCAL ROLE gf_lab_writer;
DO $$
DECLARE a uuid:='d1c10000-0000-4000-8000-000000000001'; b uuid:='d1c10000-0000-4000-8000-000000000002';
BEGIN
  IF gf_lab.auth_lock_write(a,'fixture:d1c1:alice','simulate') IS DISTINCT FROM true OR gf_lab.auth_lock_write(a,'fixture:d1c1:bob','retire') IS DISTINCT FROM true OR gf_lab.auth_lock_write(a,'fixture:d1c1:alice','retire') IS DISTINCT FROM false OR gf_lab.auth_lock_write(b,'fixture:d1c1:alice','simulate') IS DISTINCT FROM false OR gf_lab.auth_lock_write(b,'fixture:d1c1:bob','retire') IS DISTINCT FROM false OR gf_lab.auth_lock_write(a,'fixture:d1c1:disabled','simulate') IS DISTINCT FROM false OR gf_lab.auth_lock_write(a,'fixture:d1c1:alice','own-receipt') IS DISTINCT FROM false THEN RAISE EXCEPTION 'guard matriz'; END IF;
  BEGIN UPDATE gf_lab.auth_principal SET active=true WHERE principal_id='fixture:d1c1:disabled'; RAISE EXCEPTION 'writer update'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id) VALUES (b,'fixture:d1c1:disabled'); RAISE EXCEPTION 'writer insert'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM gf_lab.auth_workspace_grant; RAISE EXCEPTION 'writer select'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
\echo PASS 03 guard escritor sin autoconcesion
RESET ROLE;
-- Revocaciones secuenciales en la misma transacción de fixture; no prueban contención.
UPDATE gf_lab.auth_workspace_grant SET can_simulate=false WHERE workspace_id='d1c10000-0000-4000-8000-000000000001' AND principal_id='fixture:d1c1:alice';
UPDATE gf_lab.auth_principal SET active=false WHERE principal_id='fixture:d1c1:bob';
SET LOCAL ROLE gf_lab_writer;
DO $$ BEGIN
  IF gf_lab.auth_lock_write('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:alice','simulate') IS DISTINCT FROM false OR gf_lab.auth_check('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:alice','own-receipt') IS DISTINCT FROM true OR gf_lab.auth_lock_write('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:bob','retire') IS DISTINCT FROM false OR gf_lab.auth_check('d1c10000-0000-4000-8000-000000000001','fixture:d1c1:bob','read') IS DISTINCT FROM false THEN RAISE EXCEPTION 'revocacion'; END IF;
END $$;
\echo PASS 04 revocacion secuencial de capacidad y principal
RESET ROLE;
SET LOCAL ROLE gf_lab_auth_guard;
DO $$ BEGIN
  BEGIN UPDATE gf_lab.auth_principal SET active=true WHERE principal_id='fixture:d1c1:bob'; RAISE EXCEPTION 'guard actualizo'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE gf_lab.auth_workspace_grant SET active=false WHERE principal_id='fixture:d1c1:alice'; RAISE EXCEPTION 'guard actualizo grant'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF (SELECT count(*) FROM pg_class WHERE oid IN ('gf_lab.auth_principal'::regclass,'gf_lab.auth_workspace_grant'::regclass) AND relrowsecurity AND relforcerowsecurity) <> 2 OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname='gf_lab_auth_guard' AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) OR pg_has_role('gf_lab_writer','gf_lab_auth_guard','MEMBER') THEN RAISE EXCEPTION 'frontera guard'; END IF;
END $$;
\echo PASS 05 guard sin escritura y RLS forzada en autoridad privada
ROLLBACK;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM gf_lab.workspace WHERE workspace_id IN ('d1c10000-0000-4000-8000-000000000001','d1c10000-0000-4000-8000-000000000002')) OR EXISTS (SELECT 1 FROM gf_lab.auth_principal WHERE principal_id LIKE 'fixture:d1c1:%') THEN RAISE EXCEPTION 'fixture residual'; END IF;
END $$;
\echo PASS 06 rollback sin residuos
