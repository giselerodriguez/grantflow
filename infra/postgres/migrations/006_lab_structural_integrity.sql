-- GF-CORE-08D2: continuidad seleccionada, publicación y retiro irreversible.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '2s';
SELECT pg_advisory_xact_lock(808001);
DO $$
DECLARE r text; t text; col text;
BEGIN
  IF current_database() <> 'grantflow_lab' OR current_user <> 'gf_admin'
    OR current_setting('server_version_num')::int NOT BETWEEN 170012 AND 179999 THEN
    RAISE EXCEPTION 'Instancia incompatible';
  END IF;
  IF (SELECT count(*) FROM gf_lab.schema_migration) <> 5 OR EXISTS (
    SELECT * FROM (VALUES
      (1,'2721602d00628a95c9a68784e89002efd39e03c79a0765bffa505cd4539bf7fc'),
      (2,'8cd3c16383f3fb4eb7ac982f42c0c6c2b0e33d02541ec149a65500953e1e87c4'),
      (3,'6efb7f61d794ff43c11dd391a3c65aebc9ece8e8b8be52472793081671200714'),
      (4,'3419eb31ced3a20e5530119e533e2a3b1543086bc3695edc937ba39c95de7e03'),
      (5,'1bc51c18b1cc4682efdd25475974c0a564b7b12a7c89037395d4246e75cd008c')
    ) e(version,sha256) WHERE NOT EXISTS (
      SELECT 1 FROM gf_lab.schema_migration m WHERE m.version=e.version AND m.sha256=e.sha256 COLLATE "C"
    )
  ) THEN RAISE EXCEPTION 'Se requieren migraciones 001 a 005 esperadas'; END IF;
  IF EXISTS (SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND usename IN ('gf_lab_reader','gf_lab_writer','gf_lab_runtime')) THEN
    RAISE EXCEPTION 'Cerrar pools operativos antes de migrar';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('gf_lab_reader','gf_lab_writer','gf_lab_runtime') AND (rolsuper OR rolbypassrls OR rolcreaterole))
    OR pg_has_role('gf_lab_writer','gf_lab_runtime','SET') THEN RAISE EXCEPTION 'Roles operativos incompatibles'; END IF;
  FOREACH r IN ARRAY ARRAY['gf_lab_reader','gf_lab_writer','gf_lab_runtime'] LOOP
    FOREACH t IN ARRAY ARRAY['origin','event_node','scenario_step','request_receipt','scenario','scenario_view'] LOOP
      IF has_table_privilege(r,'gf_lab.'||t,'DELETE,TRUNCATE,TRIGGER') OR pg_has_role(r,(SELECT relowner FROM pg_class WHERE oid=('gf_lab.'||t)::regclass),'MEMBER') THEN
        RAISE EXCEPTION 'D2 privilegio incompatible: % %',r,t;
      END IF;
      IF t IN ('origin','event_node','scenario_step','request_receipt') AND has_any_column_privilege(r,'gf_lab.'||t,'UPDATE') THEN
        RAISE EXCEPTION 'D2 requiere inmutabilidad: % %',r,t;
      END IF;
    END LOOP;
    FOREACH col IN ARRAY ARRAY['workspace_id','scenario_id','origin_id','visible_id','label','parent_visible_id','parent_head','parent_count'] LOOP
      IF has_column_privilege(r,'gf_lab.scenario',col,'UPDATE') THEN RAISE EXCEPTION 'D2 identidad de escenario mutable'; END IF;
    END LOOP;
    FOREACH col IN ARRAY ARRAY['workspace_id','scenario_id'] LOOP
      IF has_column_privilege(r,'gf_lab.scenario_view',col,'UPDATE') THEN RAISE EXCEPTION 'D2 identidad de vista mutable'; END IF;
    END LOOP;
  END LOOP;
END $$;
-- Exclusión de mantenimiento, no se usa durante solicitudes ordinarias.
LOCK TABLE gf_lab.origin, gf_lab.event_node, gf_lab.scenario, gf_lab.scenario_step, gf_lab.scenario_view IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM gf_lab.origin o JOIN gf_lab.event_node e USING(workspace_id,origin_id)
    WHERE e.position=0 AND (e.head IS DISTINCT FROM o.root OR e.snapshot_id IS DISTINCT FROM o.genesis_snapshot_id)
  ) OR EXISTS (
    SELECT 1 FROM gf_lab.scenario s LEFT JOIN gf_lab.scenario_step z USING(workspace_id,scenario_id)
    GROUP BY s.workspace_id,s.scenario_id,s.operation_count
    HAVING count(z.position) <> s.operation_count+1 OR min(z.position) IS DISTINCT FROM 0 OR max(z.position) IS DISTINCT FROM s.operation_count
  ) OR EXISTS (
    SELECT 1 FROM gf_lab.scenario_step z
    JOIN gf_lab.event_node e ON (e.workspace_id,e.origin_id,e.head,e.position)=(z.workspace_id,z.origin_id,z.head,z.position)
    LEFT JOIN gf_lab.scenario_step p ON (p.workspace_id,p.scenario_id,p.position)=(z.workspace_id,z.scenario_id,z.position-1)
    WHERE z.position>0 AND (p.head IS NULL OR e.previous_head IS DISTINCT FROM p.head)
  ) THEN RAISE EXCEPTION 'D2 preflight: historial previo incompatible'; END IF;
END $$;
-- Usa el índice UNIQUE ya existente de scenario_step; permite publicar el lote después de scenario.
ALTER TABLE gf_lab.scenario ADD CONSTRAINT scenario_parent_step_fk
  FOREIGN KEY (workspace_id,scenario_id,parent_count,parent_head)
  REFERENCES gf_lab.scenario_step(workspace_id,scenario_id,position,head)
  DEFERRABLE INITIALLY DEFERRED;

CREATE FUNCTION gf_lab.d2_event_batch() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM d2_events n LEFT JOIN gf_lab.origin o
      ON (o.workspace_id,o.origin_id)=(n.workspace_id,n.origin_id)
    WHERE n.position=0 AND (o.origin_id IS NULL OR n.head IS DISTINCT FROM o.root OR n.snapshot_id IS DISTINCT FROM o.genesis_snapshot_id)
  ) THEN RAISE EXCEPTION 'd2_genesis_identity' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION gf_lab.d2_step_batch() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  -- Una consulta agrupada por INSERT; ningún bucle SQL por paso.
  IF EXISTS (
    SELECT 1 FROM d2_steps n
    LEFT JOIN gf_lab.scenario s ON (s.workspace_id,s.scenario_id,s.origin_id)=(n.workspace_id,n.scenario_id,n.origin_id)
    LEFT JOIN gf_lab.event_node e ON (e.workspace_id,e.origin_id,e.head,e.position)=(n.workspace_id,n.origin_id,n.head,n.position)
    LEFT JOIN gf_lab.scenario_step p ON (p.workspace_id,p.scenario_id,p.position)=(n.workspace_id,n.scenario_id,n.position-1)
    WHERE s.scenario_id IS NULL OR e.head IS NULL OR n.position>s.operation_count
       OR (current_user<>'gf_admin' AND s.catalog_state<>'Active')
       OR (n.position>0 AND (p.head IS NULL OR e.previous_head IS DISTINCT FROM p.head))
  ) THEN RAISE EXCEPTION 'd2_step_continuity_or_bound' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION gf_lab.d2_scenario_transition() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
DECLARE cap text := current_setting('gf.capability',true);
BEGIN
  -- El administrador confiable puede construir fixtures históricos; no es un rol operativo.
  IF TG_OP='INSERT' THEN
    IF current_user<>'gf_admin' AND (NEW.revision<>0 OR NEW.catalog_state<>'Active') THEN
      RAISE EXCEPTION 'd2_initial_scenario' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.catalog_state<>'Active' OR NEW.revision-OLD.revision<>1 THEN
    RAISE EXCEPTION 'd2_scenario_revision_or_retired' USING ERRCODE='23514';
  END IF;
  IF NEW.catalog_state='Retired' THEN
    IF (current_user<>'gf_admin' AND cap IS DISTINCT FROM 'retire') OR NEW.head IS DISTINCT FROM OLD.head OR NEW.operation_count<>OLD.operation_count THEN
      RAISE EXCEPTION 'd2_retire_transition' USING ERRCODE='23514';
    END IF;
  ELSIF NEW.catalog_state='Active' THEN
    IF (current_user<>'gf_admin' AND cap IS DISTINCT FROM 'simulate') OR NEW.operation_count<>OLD.operation_count+1 OR NEW.head=OLD.head THEN
      RAISE EXCEPTION 'd2_append_transition' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM gf_lab.event_node e JOIN gf_lab.scenario_step p
        ON (p.workspace_id,p.origin_id,p.head,p.position)=(e.workspace_id,e.origin_id,e.previous_head,e.position-1)
      WHERE (e.workspace_id,e.origin_id,e.head,e.position)=(OLD.workspace_id,OLD.origin_id,NEW.head,NEW.operation_count)
        AND p.scenario_id=OLD.scenario_id AND p.head=OLD.head AND p.position=OLD.operation_count
    ) THEN RAISE EXCEPTION 'd2_append_predecessor' USING ERRCODE='23514'; END IF;
  ELSE RAISE EXCEPTION 'd2_scenario_state' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION gf_lab.d2_view_transition() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$
DECLARE cap text := current_setting('gf.capability',true);
BEGIN
  -- El fixture adversarial de lectura altera una vista como administrador para probar replay.
  IF current_user='gf_admin' THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.revision<>0 THEN RAISE EXCEPTION 'd2_initial_view' USING ERRCODE='23514'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.revision-OLD.revision<>1 THEN RAISE EXCEPTION 'd2_view_revision' USING ERRCODE='23514'; END IF;
  IF NEW.head=OLD.head THEN
    IF cap IS DISTINCT FROM 'retire' OR NEW.view_digest IS DISTINCT FROM OLD.view_digest OR NEW.project_view IS DISTINCT FROM OLD.project_view THEN
      RAISE EXCEPTION 'd2_view_retirement_immutable' USING ERRCODE='23514';
    END IF;
  ELSIF cap IS DISTINCT FROM 'simulate' THEN
    RAISE EXCEPTION 'd2_view_append_capability' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER d2_event_batch AFTER INSERT ON gf_lab.event_node REFERENCING NEW TABLE AS d2_events FOR EACH STATEMENT EXECUTE FUNCTION gf_lab.d2_event_batch();
CREATE TRIGGER d2_step_batch AFTER INSERT ON gf_lab.scenario_step REFERENCING NEW TABLE AS d2_steps FOR EACH STATEMENT EXECUTE FUNCTION gf_lab.d2_step_batch();
CREATE TRIGGER d2_scenario_transition BEFORE INSERT OR UPDATE ON gf_lab.scenario FOR EACH ROW EXECUTE FUNCTION gf_lab.d2_scenario_transition();
CREATE TRIGGER d2_view_transition BEFORE INSERT OR UPDATE ON gf_lab.scenario_view FOR EACH ROW EXECUTE FUNCTION gf_lab.d2_view_transition();
REVOKE ALL ON FUNCTION gf_lab.d2_event_batch(),gf_lab.d2_step_batch(),gf_lab.d2_scenario_transition(),gf_lab.d2_view_transition() FROM PUBLIC;
-- EXECUTE no habilita invocación ordinaria de una función RETURNS trigger.
GRANT EXECUTE ON FUNCTION gf_lab.d2_event_batch(),gf_lab.d2_step_batch(),gf_lab.d2_scenario_transition(),gf_lab.d2_view_transition() TO gf_lab_runtime;
INSERT INTO gf_lab.schema_migration(version,sha256) VALUES (6, :'migration_sha');
COMMIT;
\echo PASS migracion 006 aplicada
