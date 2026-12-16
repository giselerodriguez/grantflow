-- CORE-12B.1. Segunda barrera de aislamiento para el runtime Server.
-- Aplicar fuera de servicio. No cambia contratos, grants ni datos económicos.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
-- No se confía en un GUC de bypass administrativo. session_user conserva
-- la identidad del login incluso dentro de funciones SECURITY DEFINER.
-- Sólo el propietario (NOLOGIN, NOBYPASSRLS) tiene política de acceso.
-- Las funciones existentes siguen comprobando principal/capacidad/actor.
DO $$
DECLARE
 scoped constant text[] := ARRAY['scope_grant','project','agreement','commitment','attestation','income','receipt','rate_current','need','category_limit','need_limit','rule_base','financial_rule','revision_policy','genesis_terms','revision_grant','closing_authority','version_evidence','consent','transition','disabled_category','disabled_need','partition_plan','joint_member','authority_mandate'];
 private constant text[] := ARRAY['institutional_principal','institutional_organization','institutional_workspace','institutional_membership','institutional_workspace_org','institutional_admin_event','institutional_legacy_grant'];
 actual text[]; expected text[]; t text;
BEGIN
 SELECT array_agg(c.relname::text ORDER BY c.relname::text COLLATE "C") INTO actual FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND c.relkind IN ('r','p');
 SELECT array_agg(x ORDER BY x COLLATE "C") INTO expected FROM unnest(scoped||private) AS u(x);
 IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'financial_rls_inventory'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='gf_fin_owner' AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN RAISE EXCEPTION 'financial_owner_role'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND c.relkind IN ('r','p','S') AND (c.relowner <> 'gf_fin_owner'::regrole OR EXISTS(SELECT 1 FROM aclexplode(c.relacl) a WHERE a.grantee<>c.relowner))) THEN RAISE EXCEPTION 'financial_relation_acl'; END IF;
 IF EXISTS(SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN LATERAL aclexplode(a.attacl) x WHERE n.nspname='gf_fin' AND a.attnum>0 AND NOT a.attisdropped AND x.grantee<>c.relowner) THEN RAISE EXCEPTION 'financial_column_acl'; END IF;
 IF EXISTS(SELECT 1 FROM (VALUES ('gf_fin_runtime_reader','gf_fin_owner'),('gf_fin_runtime_writer','gf_fin_owner'),('gf_fin_identity_admin','gf_fin_owner'),('gf_fin_runtime_reader','gf_fin_identity_admin'),('gf_fin_runtime_writer','gf_fin_identity_admin'),('gf_fin_runtime_reader','gf_fin_writer'),('gf_fin_runtime_reader','gf_fin_consenter'),('gf_fin_runtime_reader','gf_fin_config'),('gf_fin_runtime_reader','gf_fin_attestor'),('gf_fin_runtime_writer','gf_fin_reader'),('gf_fin_identity_admin','gf_fin_runtime_reader'),('gf_fin_identity_admin','gf_fin_runtime_writer'),('gf_fin_identity_admin','gf_fin_reader'),('gf_fin_identity_admin','gf_fin_writer'),('gf_fin_identity_admin','gf_fin_consenter'),('gf_fin_identity_admin','gf_fin_config'),('gf_fin_identity_admin','gf_fin_attestor')) AS r(a,b) WHERE pg_has_role(a::name,b::name,'MEMBER')) THEN RAISE EXCEPTION 'financial_role_graph'; END IF;
 IF EXISTS(SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin') THEN RAISE EXCEPTION 'unexpected_financial_policy'; END IF;
 FOREACH t IN ARRAY scoped LOOP
  -- Subconsulta no correlacionada: contexto de la sentencia, no búsqueda de
  -- grants por fila. No se filtra por principal porque consumir consentimiento
  -- exige consultar el grant de otro firmante DENTRO del mismo workspace.
  EXECUTE format($policy$CREATE POLICY financial_owner_scope ON gf_fin.%I TO gf_fin_owner
   USING (CASE WHEN (SELECT gf_fin.is_runtime()) THEN workspace_id::text = (SELECT CASE WHEN current_setting('gf.fin_principal',true) ~ '^iss-v1:[0-9a-f]{64}$' AND length(current_setting('gf.fin_principal',true))=71 THEN nullif(current_setting('gf.fin_workspace',true),'') END) ELSE true END)
   WITH CHECK (CASE WHEN (SELECT gf_fin.is_runtime()) THEN workspace_id::text = (SELECT CASE WHEN current_setting('gf.fin_principal',true) ~ '^iss-v1:[0-9a-f]{64}$' AND length(current_setting('gf.fin_principal',true))=71 THEN nullif(current_setting('gf.fin_workspace',true),'') END) ELSE true END)$policy$,t);
  EXECUTE format('ALTER TABLE gf_fin.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE gf_fin.%I FORCE ROW LEVEL SECURITY',t);
 END LOOP;
 FOREACH t IN ARRAY private LOOP
  -- Directorio y auditoría: sólo funciones administrativas no-runtime.
  -- Los perfiles Logical históricos mantienen el acceso encapsulado.
  -- Las futuras migraciones de datos deberán acreditar su contexto de operador.
  EXECUTE format('CREATE POLICY financial_owner_private ON gf_fin.%I TO gf_fin_owner USING (NOT (SELECT gf_fin.is_runtime())) WITH CHECK (NOT (SELECT gf_fin.is_runtime()))',t);
  EXECUTE format('ALTER TABLE gf_fin.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE gf_fin.%I FORCE ROW LEVEL SECURITY',t);
 END LOOP;
END $$;
COMMIT;
