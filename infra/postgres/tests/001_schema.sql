\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = gf_lab, pg_catalog;
SET LOCAL ROLE gf_lab_runtime;
-- Datos sintéticos exclusivos de integridad relacional; no constituyen un caso económico.
INSERT INTO workspace VALUES ('10000000-0000-0000-0000-000000000001','Prueba');
INSERT INTO origin (workspace_id,origin_id,root,implementation_identity,genesis,genesis_snapshot_id)
VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',repeat('a',64),convert_to('{}','UTF8'),convert_to('{}','UTF8'),'spref-'||repeat('1',64));
INSERT INTO event_node (workspace_id,origin_id,head,position,snapshot_id)
VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',repeat('a',64),0,'spref-'||repeat('1',64));
INSERT INTO scenario (workspace_id,scenario_id,origin_id,visible_id,label,head,revision,operation_count,catalog_state)
VALUES ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','fixture','Fixture',repeat('a',64),0,0,'Active');
INSERT INTO scenario_step VALUES ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',0,repeat('a',64));
INSERT INTO scenario_view VALUES ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',repeat('a',64),0,repeat('b',64),convert_to('{}','UTF8'));
SET CONSTRAINTS ALL IMMEDIATE;
\echo PASS 01 genesis y vista coherentes
DO $$ BEGIN
  BEGIN
    UPDATE event_node SET snapshot_id='spref-'||repeat('2',64) WHERE workspace_id='10000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'actualizacion de evento admitida';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM scenario_step WHERE workspace_id='10000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'borrado de historial admitido';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE scenario SET revision=1 WHERE workspace_id='10000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'vista obsoleta admitida';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    INSERT INTO event_node (workspace_id,origin_id,head,position,previous_head,snapshot_id,operation)
    VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',repeat('c',64),2,repeat('a',64),'spref-'||repeat('2',64),convert_to('{}','UTF8'));
    RAISE EXCEPTION 'predecesor de posicion invalida admitido';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;
\echo PASS 02 eventos inmutables y cabeza vinculada a vista
SET CONSTRAINTS ALL DEFERRED;
INSERT INTO event_node (workspace_id,origin_id,head,position,previous_head,snapshot_id,operation)
VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',repeat('c',64),1,repeat('a',64),'spref-'||repeat('2',64),convert_to('{"amount":{"$bigint":"115792089237316195423570985008687907853269984665640564039457584007913129639935"}}','UTF8'));
INSERT INTO scenario_step VALUES ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1,repeat('c',64));
UPDATE scenario SET head=repeat('c',64),revision=1,operation_count=1 WHERE workspace_id='10000000-0000-0000-0000-000000000001';
UPDATE scenario_view SET head=repeat('c',64),revision=1 WHERE workspace_id='10000000-0000-0000-0000-000000000001';
INSERT INTO request_receipt (workspace_id,principal_id,request_key,request_digest,action,scenario_id,outcome,response,result_head,result_revision)
VALUES ('10000000-0000-0000-0000-000000000001','local','40000000-0000-0000-0000-000000000001',repeat('d',64),'apply','30000000-0000-0000-0000-000000000001','Applied',convert_to('{}','UTF8'),repeat('c',64),1);
SET CONSTRAINTS ALL IMMEDIATE;
DO $$ BEGIN
  IF (SELECT convert_from(operation,'UTF8') FROM event_node WHERE position=1 AND workspace_id='10000000-0000-0000-0000-000000000001') <> '{"amount":{"$bigint":"115792089237316195423570985008687907853269984665640564039457584007913129639935"}}' THEN RAISE EXCEPTION 'bytes alterados'; END IF;
  BEGIN
    INSERT INTO request_receipt SELECT * FROM request_receipt WHERE workspace_id='10000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'clave de solicitud duplicada admitida';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    UPDATE request_receipt SET response=convert_to('x','UTF8') WHERE workspace_id='10000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'acuse modificable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
\echo PASS 03 sucesor y acuse coherentes; bytes exactos y unicidad
-- Segundo origen del mismo workspace; el nodo no debe poder entrar en otra rama.
SET CONSTRAINTS ALL DEFERRED;
INSERT INTO origin (workspace_id,origin_id,root,implementation_identity,genesis,genesis_snapshot_id)
VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',repeat('e',64),convert_to('{}','UTF8'),convert_to('{}','UTF8'),'spref-'||repeat('3',64));
INSERT INTO event_node (workspace_id,origin_id,head,position,snapshot_id)
VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',repeat('e',64),0,'spref-'||repeat('3',64));
INSERT INTO event_node (workspace_id,origin_id,head,position,previous_head,snapshot_id,operation)
VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',repeat('f',64),1,repeat('e',64),'spref-'||repeat('4',64),convert_to('{}','UTF8')),
       ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',repeat('9',64),2,repeat('f',64),'spref-'||repeat('5',64),convert_to('{}','UTF8'));
SET CONSTRAINTS ALL IMMEDIATE;
DO $$ BEGIN
  BEGIN
    INSERT INTO scenario_step VALUES ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',2,repeat('9',64));
    RAISE EXCEPTION 'nodo de otro origen admitido';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  UPDATE scenario SET catalog_state='Retired' WHERE workspace_id='10000000-0000-0000-0000-000000000001';
  BEGIN
    INSERT INTO scenario (workspace_id,scenario_id,origin_id,visible_id,label,head,revision,operation_count,catalog_state)
    VALUES ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','fixture','Fixture 2',repeat('a',64),0,0,'Active');
    RAISE EXCEPTION 'reutilizacion ID retirado admitida';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
\echo PASS 04 origen acotado y reserva de identidad retirada
ROLLBACK;
RESET ROLE;
SELECT NOT EXISTS (SELECT 1 FROM gf_lab.workspace WHERE workspace_id='10000000-0000-0000-0000-000000000001') AS clean \gset
\if :clean
\echo PASS 05 rollback sin datos de prueba
\else
SELECT 1/0;
\endif
