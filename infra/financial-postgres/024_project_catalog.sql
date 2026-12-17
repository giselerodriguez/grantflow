-- CORE-12C.1: proyección acotada para navegación; no modifica estados económicos.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE FUNCTION gf_fin.read_project_catalog(w gf_fin.ident, after_id gf_fin.ident) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text; items jsonb; next_id text; actors jsonb; own_receipt boolean;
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
 RETURN jsonb_build_object('workspaceId',w,'profile','dual-adaptive/v2','mode','InstitutionalAccounting','items',items,'next',next_id,'configureActors',CASE WHEN jsonb_array_length(actors)>50 THEN '[]'::jsonb ELSE actors END,'configureOverflow',jsonb_array_length(actors)>50,'ownReceipt',own_receipt);
END $$;
REVOKE ALL ON FUNCTION gf_fin.read_project_catalog(gf_fin.ident,gf_fin.ident) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.read_project_catalog(gf_fin.ident,gf_fin.ident) TO gf_fin_runtime_reader;
COMMIT;
