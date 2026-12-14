-- GF-CORE-08B1. Aplicación única, transaccional, en la instancia dedicada.
-- No contiene reglas de adjudicación ni efectos financieros reales.
BEGIN;
SELECT pg_advisory_xact_lock(808001); -- Exclusivamente instalación de esquema.
CREATE ROLE gf_lab_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE SCHEMA gf_lab;
REVOKE ALL ON SCHEMA gf_lab FROM PUBLIC;
SET LOCAL search_path = gf_lab, pg_catalog;

CREATE DOMAIN digest256 AS text COLLATE "C"
  CHECK (length(VALUE) = 64 AND VALUE !~ '[^0-9a-f]');
CREATE DOMAIN lab_id AS text COLLATE "C"
  CHECK (length(VALUE) BETWEEN 1 AND 128 AND VALUE !~ '[^A-Za-z0-9._:-]');
CREATE DOMAIN sp_snapshot AS text COLLATE "C"
  CHECK (length(VALUE) = 70 AND left(VALUE, 6) = 'spref-' AND substring(VALUE, 7) !~ '[^0-9a-f]');
CREATE DOMAIN canonical_bytes AS bytea
  CHECK (octet_length(VALUE) BETWEEN 1 AND 16777216);

CREATE TABLE schema_migration (
  version integer PRIMARY KEY CHECK (version > 0),
  sha256 digest256 NOT NULL,
  installed_at timestamptz NOT NULL DEFAULT transaction_timestamp()
);
CREATE TABLE workspace (
  workspace_id uuid PRIMARY KEY,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 256)
);
CREATE TABLE origin (
  workspace_id uuid NOT NULL REFERENCES workspace,
  origin_id uuid NOT NULL,
  root digest256 NOT NULL,
  implementation_identity canonical_bytes NOT NULL,
  genesis canonical_bytes NOT NULL,
  genesis_snapshot_id sp_snapshot NOT NULL,
  genesis_position integer GENERATED ALWAYS AS (0) STORED,
  PRIMARY KEY (workspace_id, origin_id),
  UNIQUE (workspace_id, root)
);
CREATE TABLE event_node (
  workspace_id uuid NOT NULL,
  origin_id uuid NOT NULL,
  head digest256 NOT NULL,
  position integer NOT NULL CHECK (position BETWEEN 0 AND 2048),
  previous_head digest256,
  previous_position integer GENERATED ALWAYS AS (CASE WHEN position > 0 THEN position - 1 END) STORED,
  snapshot_id sp_snapshot NOT NULL,
  operation canonical_bytes,
  PRIMARY KEY (workspace_id, origin_id, head),
  UNIQUE (workspace_id, origin_id, head, position),
  FOREIGN KEY (workspace_id, origin_id) REFERENCES origin,
  FOREIGN KEY (workspace_id, origin_id, previous_head, previous_position)
    REFERENCES event_node (workspace_id, origin_id, head, position),
  CHECK ((position = 0 AND previous_head IS NULL AND operation IS NULL)
      OR (position > 0 AND previous_head IS NOT NULL AND operation IS NOT NULL))
);
CREATE UNIQUE INDEX event_single_genesis ON event_node (workspace_id, origin_id) WHERE position = 0;
ALTER TABLE origin ADD CONSTRAINT origin_genesis_fk
  FOREIGN KEY (workspace_id, origin_id, root, genesis_position)
  REFERENCES event_node (workspace_id, origin_id, head, position) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE scenario (
  workspace_id uuid NOT NULL,
  scenario_id uuid NOT NULL,
  origin_id uuid NOT NULL,
  visible_id lab_id NOT NULL,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 256),
  head digest256 NOT NULL,
  revision bigint NOT NULL CHECK (revision >= 0),
  operation_count integer NOT NULL CHECK (operation_count BETWEEN 0 AND 2048),
  catalog_state text NOT NULL CHECK (catalog_state IN ('Active','Retired')),
  -- Procedencia declarada, no una autorización ni una FK a un padre local.
  parent_visible_id lab_id,
  parent_head digest256,
  parent_count integer,
  PRIMARY KEY (workspace_id, scenario_id),
  UNIQUE (workspace_id, visible_id), -- Reserva permanente, incluso retirado.
  UNIQUE (workspace_id, scenario_id, origin_id),
  UNIQUE (workspace_id, scenario_id, head, revision),
  FOREIGN KEY (workspace_id, origin_id) REFERENCES origin,
  CHECK ((parent_visible_id IS NULL AND parent_head IS NULL AND parent_count IS NULL)
      OR (parent_visible_id IS NOT NULL AND parent_head IS NOT NULL AND parent_count IS NOT NULL
          AND parent_visible_id <> visible_id AND parent_count BETWEEN 0 AND operation_count))
);
CREATE INDEX scenario_catalog_idx ON scenario (workspace_id, catalog_state, visible_id);
CREATE TABLE scenario_step (
  workspace_id uuid NOT NULL,
  scenario_id uuid NOT NULL,
  origin_id uuid NOT NULL,
  position integer NOT NULL CHECK (position BETWEEN 0 AND 2048),
  head digest256 NOT NULL,
  PRIMARY KEY (workspace_id, scenario_id, position),
  UNIQUE (workspace_id, scenario_id, position, head),
  FOREIGN KEY (workspace_id, scenario_id, origin_id) REFERENCES scenario (workspace_id, scenario_id, origin_id),
  FOREIGN KEY (workspace_id, origin_id, head, position) REFERENCES event_node (workspace_id, origin_id, head, position)
);
ALTER TABLE scenario ADD CONSTRAINT scenario_head_fk
  FOREIGN KEY (workspace_id, scenario_id, operation_count, head)
  REFERENCES scenario_step (workspace_id, scenario_id, position, head) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE scenario_view (
  workspace_id uuid NOT NULL,
  scenario_id uuid NOT NULL,
  head digest256 NOT NULL,
  revision bigint NOT NULL CHECK (revision >= 0),
  view_digest digest256 NOT NULL,
  project_view canonical_bytes NOT NULL,
  PRIMARY KEY (workspace_id, scenario_id),
  UNIQUE (workspace_id, scenario_id, head, revision),
  FOREIGN KEY (workspace_id, scenario_id, head, revision)
    REFERENCES scenario (workspace_id, scenario_id, head, revision) DEFERRABLE INITIALLY DEFERRED
);
ALTER TABLE scenario ADD CONSTRAINT scenario_view_fk
  FOREIGN KEY (workspace_id, scenario_id, head, revision)
  REFERENCES scenario_view (workspace_id, scenario_id, head, revision) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE request_receipt (
  workspace_id uuid NOT NULL REFERENCES workspace,
  principal_id lab_id NOT NULL,
  request_key uuid NOT NULL,
  request_digest digest256 NOT NULL,
  action text NOT NULL CHECK (action IN ('create','import','fork','apply','remove')),
  scenario_id uuid,
  outcome text NOT NULL CHECK (outcome IN ('Applied','Rejected')),
  response canonical_bytes NOT NULL,
  result_head digest256,
  result_revision bigint CHECK (result_revision >= 0),
  recorded_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
  PRIMARY KEY (workspace_id, principal_id, request_key),
  FOREIGN KEY (workspace_id, scenario_id) REFERENCES scenario (workspace_id, scenario_id),
  CHECK ((result_head IS NULL) = (result_revision IS NULL)),
  CHECK (outcome <> 'Applied' OR (scenario_id IS NOT NULL AND result_head IS NOT NULL)),
  CHECK (result_head IS NULL OR scenario_id IS NOT NULL)
);

-- Permisos de la futura aplicación. La cuenta de conexión NO se crea aún.
-- No es aislamiento multi-tenant frente al rol SQL: el ámbito se verifica en repositorio.
GRANT USAGE ON SCHEMA gf_lab TO gf_lab_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA gf_lab TO gf_lab_runtime;
GRANT INSERT ON workspace, origin, scenario, event_node, scenario_step, scenario_view, request_receipt TO gf_lab_runtime;
GRANT UPDATE (head, revision, operation_count, catalog_state) ON scenario TO gf_lab_runtime;
GRANT UPDATE (head, revision, view_digest, project_view) ON scenario_view TO gf_lab_runtime;
INSERT INTO schema_migration (version, sha256) VALUES (1, :'migration_sha');
COMMIT;
