-- CORE-12B.1: directorio financiero institucional y revocación efectiva.
-- Instalar fuera de servicio: los grants Server sin procedencia institucional
-- se preservan en cuarentena, NO se traducen automáticamente a membresías.
BEGIN;
CREATE ROLE gf_fin_identity_admin NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE TABLE gf_fin.institutional_principal (
 principal_id text COLLATE "C" PRIMARY KEY CHECK(principal_id ~ '^iss-v1:[0-9a-f]{64}$' AND length(principal_id)=71),
 active boolean NOT NULL
);
CREATE TABLE gf_fin.institutional_organization (organization_id gf_fin.ident PRIMARY KEY);
CREATE TABLE gf_fin.institutional_workspace (workspace_id gf_fin.ident PRIMARY KEY);
CREATE TABLE gf_fin.institutional_membership (
 principal_id text COLLATE "C" NOT NULL REFERENCES gf_fin.institutional_principal,
 organization_id gf_fin.ident NOT NULL REFERENCES gf_fin.institutional_organization,
 active boolean NOT NULL, PRIMARY KEY(principal_id,organization_id)
);
CREATE TABLE gf_fin.institutional_workspace_org (
 workspace_id gf_fin.ident NOT NULL REFERENCES gf_fin.institutional_workspace,
 organization_id gf_fin.ident NOT NULL REFERENCES gf_fin.institutional_organization,
 active boolean NOT NULL, PRIMARY KEY(workspace_id,organization_id)
);
CREATE TABLE gf_fin.institutional_admin_event (
 event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 operator_login name NOT NULL DEFAULT session_user,
 operation text NOT NULL, detail jsonb NOT NULL
);
CREATE TABLE gf_fin.institutional_legacy_grant (LIKE gf_fin.scope_grant INCLUDING CONSTRAINTS INCLUDING INDEXES);
INSERT INTO gf_fin.institutional_legacy_grant SELECT * FROM gf_fin.scope_grant WHERE login_name ~ '^iss-v1:[0-9a-f]{64}$' AND length(login_name)=71;
DELETE FROM gf_fin.scope_grant WHERE login_name ~ '^iss-v1:[0-9a-f]{64}$' AND length(login_name)=71;
INSERT INTO gf_fin.institutional_admin_event(operation,detail) SELECT 'QuarantineLegacy',jsonb_build_object('count',count(*)) FROM gf_fin.institutional_legacy_grant;
ALTER TABLE gf_fin.scope_grant ADD COLUMN organization_id gf_fin.ident;
ALTER TABLE gf_fin.scope_grant ADD CONSTRAINT institutional_grant_origin CHECK ((organization_id IS NOT NULL) = (login_name ~ '^iss-v1:[0-9a-f]{64}$' AND length(login_name)=71));
ALTER TABLE gf_fin.scope_grant ADD FOREIGN KEY(login_name,organization_id) REFERENCES gf_fin.institutional_membership(principal_id,organization_id);
ALTER TABLE gf_fin.scope_grant ADD FOREIGN KEY(workspace_id,organization_id) REFERENCES gf_fin.institutional_workspace_org;
-- Búsquedas inversas sólo para revocación administrativa, no para cada operación.
CREATE INDEX scope_grant_principal_org_idx ON gf_fin.scope_grant(login_name,organization_id,workspace_id) WHERE organization_id IS NOT NULL;
CREATE INDEX scope_grant_workspace_org_idx ON gf_fin.scope_grant(workspace_id,organization_id) WHERE organization_id IS NOT NULL;

-- Registrar procedencia de altas y bajas sin modificar recibos ni evidencias.
CREATE FUNCTION gf_fin.audit_institutional_grant() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF TG_OP IN ('DELETE','UPDATE') THEN
  IF OLD.organization_id IS NOT NULL THEN INSERT INTO gf_fin.institutional_admin_event(operation,detail) VALUES('RevokeGrant',to_jsonb(OLD)); END IF;
 END IF;
 IF TG_OP IN ('INSERT','UPDATE') THEN
  IF NEW.organization_id IS NOT NULL THEN INSERT INTO gf_fin.institutional_admin_event(operation,detail) VALUES('IssueGrant',to_jsonb(NEW)); END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER institutional_grant_audit AFTER INSERT OR UPDATE OR DELETE ON gf_fin.scope_grant FOR EACH ROW EXECUTE FUNCTION gf_fin.audit_institutional_grant();

CREATE FUNCTION gf_fin.admin_set_principal(p text, enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 -- La fila se bloquea antes de modificar cualquier grant del principal.
 INSERT INTO gf_fin.institutional_principal VALUES(p,enabled) ON CONFLICT(principal_id) DO UPDATE SET active=excluded.active;
 IF NOT enabled THEN DELETE FROM gf_fin.scope_grant g WHERE g.login_name=p AND g.organization_id IS NOT NULL; END IF;
 INSERT INTO gf_fin.institutional_admin_event(operation,detail) VALUES('SetPrincipal',jsonb_build_object('principalId',p,'active',enabled));
END $$;
CREATE FUNCTION gf_fin.admin_add_organization(o gf_fin.ident) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 INSERT INTO gf_fin.institutional_organization VALUES(o);
 INSERT INTO gf_fin.institutional_admin_event(operation,detail) VALUES('AddOrganization',jsonb_build_object('organizationId',o));
END $$;
CREATE FUNCTION gf_fin.admin_add_workspace(w gf_fin.ident) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 INSERT INTO gf_fin.institutional_workspace VALUES(w);
 INSERT INTO gf_fin.institutional_admin_event(operation,detail) VALUES('AddWorkspace',jsonb_build_object('workspaceId',w));
END $$;
CREATE FUNCTION gf_fin.admin_set_membership(p text,o gf_fin.ident,enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM gf_fin.institutional_principal z WHERE z.principal_id=p FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unknown_principal' USING ERRCODE='42501'; END IF;
 INSERT INTO gf_fin.institutional_membership VALUES(p,o,enabled) ON CONFLICT(principal_id,organization_id) DO UPDATE SET active=excluded.active;
 IF NOT enabled THEN DELETE FROM gf_fin.scope_grant g WHERE g.login_name=p AND g.organization_id=o; END IF;
 INSERT INTO gf_fin.institutional_admin_event(operation,detail) VALUES('SetMembership',jsonb_build_object('principalId',p,'organizationId',o,'active',enabled));
END $$;
CREATE FUNCTION gf_fin.admin_set_workspace_org(w gf_fin.ident,o gf_fin.ident,enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 INSERT INTO gf_fin.institutional_workspace_org VALUES(w,o,enabled) ON CONFLICT(workspace_id,organization_id) DO UPDATE SET active=excluded.active;
 IF NOT enabled THEN DELETE FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.organization_id=o; END IF;
 INSERT INTO gf_fin.institutional_admin_event(operation,detail) VALUES('SetWorkspaceOrganization',jsonb_build_object('workspaceId',w,'organizationId',o,'active',enabled));
END $$;
CREATE FUNCTION gf_fin.admin_issue_grant(p text,o gf_fin.ident,w gf_fin.ident,cap text,a gf_fin.ident) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE epoch bigint;
BEGIN
 -- Orden administrativo: principal, membresía, vínculo de workspace, grant.
 -- No se mantienen estos locks durante AE. El runtime conserva su lock de grant.
 PERFORM 1 FROM gf_fin.institutional_principal z WHERE z.principal_id=p AND z.active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'inactive_principal' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM gf_fin.institutional_membership z WHERE z.principal_id=p AND z.organization_id=o AND z.active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'inactive_membership' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM gf_fin.institutional_workspace_org z WHERE z.workspace_id=w AND z.organization_id=o AND z.active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'inactive_workspace_org' USING ERRCODE='42501'; END IF;
 -- Sin herencia ni unión implícita de dos fuentes para la misma clave efectiva.
 IF cap IN ('Read','OwnReceipt') AND a<>'workspace' THEN RAISE EXCEPTION 'workspace_capability' USING ERRCODE='42501'; END IF;
 INSERT INTO gf_fin.scope_grant(workspace_id,login_name,capability,actor_id,organization_id) VALUES(w,p,cap,a,o) RETURNING grant_epoch INTO epoch;
 RETURN epoch;
END $$;
CREATE FUNCTION gf_fin.admin_revoke_grant(p text,w gf_fin.ident,cap text,a gf_fin.ident) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM gf_fin.institutional_principal z WHERE z.principal_id=p FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 DELETE FROM gf_fin.scope_grant g WHERE g.login_name=p AND g.workspace_id=w AND g.capability=cap AND g.actor_id=a AND g.organization_id IS NOT NULL;
 RETURN FOUND;
END $$;
REVOKE ALL ON TABLE gf_fin.institutional_principal,gf_fin.institutional_organization,gf_fin.institutional_workspace,gf_fin.institutional_membership,gf_fin.institutional_workspace_org,gf_fin.institutional_admin_event,gf_fin.institutional_legacy_grant FROM PUBLIC,gf_fin_identity_admin,gf_fin_runtime_reader,gf_fin_runtime_writer;
REVOKE ALL ON FUNCTION gf_fin.audit_institutional_grant(),gf_fin.admin_set_principal(text,boolean),gf_fin.admin_add_organization(gf_fin.ident),gf_fin.admin_add_workspace(gf_fin.ident),gf_fin.admin_set_membership(text,gf_fin.ident,boolean),gf_fin.admin_set_workspace_org(gf_fin.ident,gf_fin.ident,boolean),gf_fin.admin_issue_grant(text,gf_fin.ident,gf_fin.ident,text,gf_fin.ident),gf_fin.admin_revoke_grant(text,gf_fin.ident,text,gf_fin.ident) FROM PUBLIC;
GRANT USAGE ON SCHEMA gf_fin TO gf_fin_identity_admin;
GRANT EXECUTE ON FUNCTION gf_fin.admin_set_principal(text,boolean),gf_fin.admin_add_organization(gf_fin.ident),gf_fin.admin_add_workspace(gf_fin.ident),gf_fin.admin_set_membership(text,gf_fin.ident,boolean),gf_fin.admin_set_workspace_org(gf_fin.ident,gf_fin.ident,boolean),gf_fin.admin_issue_grant(text,gf_fin.ident,gf_fin.ident,text,gf_fin.ident),gf_fin.admin_revoke_grant(text,gf_fin.ident,text,gf_fin.ident) TO gf_fin_identity_admin;
COMMIT;
