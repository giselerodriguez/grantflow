-- CORE-12C.1: directorio de facultades propias y lectura administrativa aislada.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE OR REPLACE FUNCTION gf_fin.read_project_catalog(w gf_fin.ident, after_id gf_fin.ident) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text; items jsonb; next_id text; actors jsonb; own_receipt boolean; faculties jsonb;
BEGIN
 IF NOT pg_has_role(session_user,'gf_fin_runtime_reader','MEMBER') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 actor:=gf_fin.caller(w);
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=actor AND g.capability='Read' AND g.actor_id='workspace') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 -- Keyset sobre PK existente. Leer 51 para saber si existe otra página; no COUNT global.
 SELECT coalesce(jsonb_agg(jsonb_build_object('projectId',p.project_id,'phase',p.phase,'head',p.head::text,'termsReady',p.terms_ready,'currencyId',p.currency_id,'unitId',p.budget_unit_id,'assetId',p.asset_id,'validUntil',p.valid_until::text) ORDER BY p.project_id),'[]'::jsonb)
 INTO items FROM (SELECT z.project_id,z.phase,z.head,z.terms_ready,z.currency_id,z.budget_unit_id,z.asset_id,z.valid_until FROM gf_fin.project z WHERE z.workspace_id=w AND z.clock_mode='Server' AND z.profile='dual-adaptive/v2' AND (after_id IS NULL OR z.project_id>after_id) ORDER BY z.project_id LIMIT 51) p;
 IF jsonb_array_length(items)=51 THEN next_id:=items->49->>'projectId';items:=items-50;END IF;
 -- Sólo facultades propias y su organización de procedencia. No directorio privado.
 SELECT coalesce(jsonb_agg(jsonb_build_object('actorId',g.actor_id,'organizationId',g.organization_id) ORDER BY g.actor_id),'[]'::jsonb) INTO actors FROM (SELECT s.actor_id,s.organization_id FROM gf_fin.scope_grant s WHERE s.workspace_id=w AND s.login_name=actor AND s.capability='Configure' AND s.organization_id IS NOT NULL ORDER BY s.actor_id LIMIT 51) g;
 SELECT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=actor AND g.capability='OwnReceipt' AND g.actor_id='workspace') INTO own_receipt;
 -- Una sola lectura acotada de la clave primaria por principal y ámbito.
 SELECT coalesce(jsonb_agg(jsonb_build_object('capability',g.capability,'actorId',g.actor_id,'organizationId',g.organization_id) ORDER BY g.capability,g.actor_id),'[]'::jsonb) INTO faculties
 FROM (SELECT s.capability,s.actor_id,s.organization_id FROM gf_fin.scope_grant s WHERE s.workspace_id=w AND s.login_name=actor AND s.organization_id IS NOT NULL ORDER BY s.capability,s.actor_id LIMIT 257) g;
 RETURN jsonb_build_object('ownFaculties',CASE WHEN jsonb_array_length(faculties)>256 THEN '[]'::jsonb ELSE faculties END,'facultiesOverflow',jsonb_array_length(faculties)>256,'workspaceId',w,'profile','dual-adaptive/v2','mode','InstitutionalAccounting','items',items,'next',next_id,'configureActors',CASE WHEN jsonb_array_length(actors)>50 THEN '[]'::jsonb ELSE actors END,'configureOverflow',jsonb_array_length(actors)>50,'ownReceipt',own_receipt);
END $$;
REVOKE ALL ON FUNCTION gf_fin.read_project_catalog(gf_fin.ident,gf_fin.ident) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.read_project_catalog(gf_fin.ident,gf_fin.ident) TO gf_fin_runtime_reader;
-- Directorio privado: sólo el operador, no se abre una política RLS al runtime.
CREATE FUNCTION gf_fin.admin_read_directory(k text,p text,w gf_fin.ident,c text,a text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE items jsonb; next_id text;
BEGIN
 IF gf_fin.is_runtime() OR NOT pg_has_role(session_user,'gf_fin_identity_admin','MEMBER') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 IF k='principals' AND p IS NULL AND w IS NULL AND c IS NULL THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE "C"),'[]'::jsonb) INTO items FROM (SELECT principal_id AS id,active FROM gf_fin.institutional_principal WHERE a IS NULL OR principal_id>a COLLATE "C" ORDER BY principal_id LIMIT 51) x;
 ELSIF k='organizations' AND p IS NULL AND w IS NULL AND c IS NULL THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) INTO items FROM (SELECT organization_id AS id FROM gf_fin.institutional_organization WHERE a IS NULL OR organization_id>a::gf_fin.ident ORDER BY organization_id LIMIT 51) x;
 ELSIF k='workspaces' AND p IS NULL AND w IS NULL AND c IS NULL THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) INTO items FROM (SELECT workspace_id AS id FROM gf_fin.institutional_workspace WHERE a IS NULL OR workspace_id>a::gf_fin.ident ORDER BY workspace_id LIMIT 51) x;
 ELSIF k='memberships' AND p IS NOT NULL AND w IS NULL AND c IS NULL THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) INTO items FROM (SELECT organization_id AS id,active FROM gf_fin.institutional_membership WHERE principal_id=p AND (a IS NULL OR organization_id>a::gf_fin.ident) ORDER BY organization_id LIMIT 51) x;
 ELSIF k='workspaceOrganizations' AND p IS NULL AND w IS NOT NULL AND c IS NULL THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) INTO items FROM (SELECT organization_id AS id,active FROM gf_fin.institutional_workspace_org WHERE workspace_id=w AND (a IS NULL OR organization_id>a::gf_fin.ident) ORDER BY organization_id LIMIT 51) x;
 ELSIF k='grants' AND p IS NOT NULL AND w IS NOT NULL AND c IN ('Read','OwnReceipt','Configure','Accredit','Write','Consent','Execute') THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb) INTO items FROM (SELECT actor_id AS id,organization_id,grant_epoch::text FROM gf_fin.scope_grant WHERE workspace_id=w AND login_name=p AND capability=c AND organization_id IS NOT NULL AND (a IS NULL OR actor_id>a::gf_fin.ident) ORDER BY actor_id LIMIT 51) x;
 ELSE RAISE EXCEPTION 'directory_scope' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(items)=51 THEN next_id:=items->49->>'id';items:=items-50;END IF;
 RETURN jsonb_build_object('items',items,'next',next_id);
END $$;
REVOKE ALL ON FUNCTION gf_fin.admin_read_directory(text,text,gf_fin.ident,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.admin_read_directory(text,text,gf_fin.ident,text,text) TO gf_fin_identity_admin;
COMMIT;
