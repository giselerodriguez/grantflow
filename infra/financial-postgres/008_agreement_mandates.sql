-- CORE-12A: mandatos explícitos de acuerdos. No cambia titulares, máximos ni capital.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
ALTER TABLE gf_fin.revision_grant ADD COLUMN action text NOT NULL DEFAULT 'ReviseAgreementLimits'
 CHECK(action IN ('ReviseAgreementLimits','ReviseAgreementEligibility','ReviseAgreementEligibilityStatus'));
-- No hay FK hacia las claves antiguas de revision_grant. Se mantienen FKs de salida.
-- Las columnas de identidad son las mismas; la unicidad de parte/actor ahora es por facultad.
DO $$ DECLARE k record; BEGIN
 FOR k IN SELECT conname FROM pg_constraint WHERE conrelid='gf_fin.revision_grant'::regclass AND contype IN ('p','u') LOOP
  EXECUTE format('ALTER TABLE gf_fin.revision_grant DROP CONSTRAINT %I',k.conname);
 END LOOP;
END $$;
ALTER TABLE gf_fin.revision_grant ADD PRIMARY KEY(workspace_id,project_id,agreement_id,action,party_id),
 ADD UNIQUE(workspace_id,project_id,agreement_id,action,actor_id),
 ADD UNIQUE(workspace_id,project_id,agreement_id,grant_id);
-- En políticas anteriores los titulares eran las partes de los grants de máximos.
-- En las nuevas políticas constan explícitamente y subsisten con cero grants.
CREATE OR REPLACE FUNCTION gf_fin.direct_parties(w gf_fin.ident,j gf_fin.ident,a gf_fin.ident) RETURNS text[] LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT array_agg(id ORDER BY id COLLATE "C") FROM (
  SELECT funder_id::text AS id FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a
  UNION SELECT g.party_id::text FROM gf_fin.revision_grant g JOIN gf_fin.revision_policy p USING(workspace_id,project_id,agreement_id)
  WHERE g.workspace_id=w AND g.project_id=j AND g.agreement_id=a AND NOT(p.body ? 'requiredParties')
  UNION SELECT v FROM gf_fin.revision_policy p CROSS JOIN LATERAL jsonb_array_elements_text(p.body->'requiredParties') k(v)
  WHERE p.workspace_id=w AND p.project_id=j AND p.agreement_id=a
 ) s
$$;
CREATE FUNCTION gf_fin.mandate_actors(w gf_fin.ident,j gf_fin.ident,a gf_fin.ident,t numeric,faculty text) RETURNS text[] LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE actors text[]; parties text[]; required text[]; policy jsonb;
BEGIN
 IF faculty NOT IN ('ReviseAgreementLimits','ReviseAgreementEligibility','ReviseAgreementEligibilityStatus') THEN RAISE EXCEPTION 'mandate_faculty';END IF;
 SELECT body INTO policy FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF NOT FOUND OR NOT gf_fin.window_ok(policy,t,t+1) THEN RAISE EXCEPTION 'revision_policy';END IF;
 required:=gf_fin.direct_parties(w,j,a);
 SELECT array_agg(g.actor_id::text ORDER BY g.actor_id::text COLLATE "C"),array_agg(g.party_id::text ORDER BY g.party_id::text COLLATE "C") INTO actors,parties
 FROM gf_fin.revision_grant g WHERE g.workspace_id=w AND g.project_id=j AND g.agreement_id=a AND g.action=faculty AND g.valid_from<=t AND t<g.valid_until;
 IF required IS NULL OR parties IS DISTINCT FROM required THEN RAISE EXCEPTION 'revision_policy';END IF;
 RETURN actors;
END $$;
CREATE OR REPLACE FUNCTION gf_fin.revision_actors(w gf_fin.ident,j gf_fin.ident,a gf_fin.ident,t numeric) RETURNS text[] LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT gf_fin.mandate_actors(w,j,a,t,'ReviseAgreementLimits')
$$;
-- Conserva el ejecutor del perfil histórico; la nueva política sólo puede crearse en v2.
ALTER FUNCTION gf_fin.delegation_effects(gf_fin.ident,gf_fin.ident,jsonb,gf_fin.project,jsonb) RENAME TO delegation_effects_v1;
CREATE FUNCTION gf_fin.delegation_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE t numeric:=gf_fin.num(p,'at');x jsonb:=p->'after';old jsonb;a gf_fin.ident;ag gf_fin.agreement%ROWTYPE;actors text[];parties text[];ev jsonb;g jsonb; vf gf_fin.u64; vu gf_fin.u64; v gf_fin.u64; pol gf_fin.ident; gs jsonb; revoking boolean:=p->>'operation'='RevokeDelegation'; removed text[];
BEGIN
 IF pr.profile='dual-adaptive/v1' AND NOT revoking THEN RETURN gf_fin.delegation_effects_v1(w,j,p,pr,ids);END IF;
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','targetId','after']);
 IF pr.profile<>'dual-adaptive/v2' OR pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<pr.valid_until) THEN RAISE EXCEPTION 'revision_project';END IF;
 a:=gf_fin.ident_field(p,'targetId');
 SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF NOT FOUND OR NOT(ag.valid_from<=t AND t<ag.valid_until) THEN RAISE EXCEPTION 'agreement_window';END IF;
 PERFORM gf_fin.fields(x,ARRAY['agreementId','policyId','version','validFrom','validUntil','requiredParties','grants']);
 pol:=gf_fin.ident_field(x,'policyId');v:=gf_fin.num(x,'version');vf:=gf_fin.num(x,'validFrom');vu:=gf_fin.num(x,'validUntil');
 SELECT body INTO old FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF gf_fin.ident_field(x,'agreementId')<>a OR NOT(vf<vu) OR (old IS NULL AND v<>1) OR (old IS NOT NULL AND (pol<>gf_fin.ident_field(old,'policyId') OR v<>gf_fin.num(old,'version')+1)) THEN RAISE EXCEPTION 'policy_successor';END IF;
 IF revoking THEN
  IF old IS NULL OR vf<>gf_fin.num(old,'validFrom') OR vu<>gf_fin.num(old,'validUntil') THEN RAISE EXCEPTION 'mandate_revocation';END IF;
 ELSE IF vf<>t OR vu>pr.valid_until THEN RAISE EXCEPTION 'policy_successor';END IF;END IF;
 IF EXISTS(SELECT 1 FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id<>a AND z.body->>'policyId'=pol) THEN RAISE EXCEPTION 'policy_identity';END IF;
 actors:=gf_fin.direct_parties(w,j,a);
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(gf_fin.arr(x,'requiredParties',512)) k(z) WHERE jsonb_typeof(z)<>'string') THEN RAISE EXCEPTION 'party_change';END IF;
 SELECT array_agg((z::gf_fin.ident)::text ORDER BY z COLLATE "C") INTO parties FROM jsonb_array_elements_text(x->'requiredParties') k(z);
 IF actors IS NULL OR parties IS DISTINCT FROM actors THEN RAISE EXCEPTION 'party_change';END IF;
 gs:=gf_fin.arr(x,'grants',512);
 IF (SELECT count(*) FROM gf_fin.revision_grant z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id<>a)+jsonb_array_length(gs)>8192 THEN RAISE EXCEPTION 'grant_cardinality';END IF;
 FOR g IN SELECT value FROM jsonb_array_elements(gs) LOOP
  PERFORM gf_fin.fields(g,ARRAY['partyId','actorId','grantId','action','validFrom','validUntil']);
  PERFORM gf_fin.ident_field(g,'actorId'),gf_fin.ident_field(g,'grantId');
  IF NOT(gf_fin.ident_field(g,'partyId')::text=ANY(parties)) OR gf_fin.str(g,'action') NOT IN ('ReviseAgreementLimits','ReviseAgreementEligibility','ReviseAgreementEligibilityStatus') OR NOT(vf<=gf_fin.num(g,'validFrom') AND gf_fin.num(g,'validFrom')<gf_fin.num(g,'validUntil') AND gf_fin.num(g,'validUntil')<=vu) THEN RAISE EXCEPTION 'grant_change';END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(gs) z(g) GROUP BY z.g->>'partyId',z.g->>'action' HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(gs) z(g) GROUP BY z.g->>'actorId',z.g->>'action' HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(gs) z(g) GROUP BY z.g->>'grantId' HAVING count(*)>1) THEN RAISE EXCEPTION 'grant_duplicate';END IF;
 -- Revocar unilateralmente sólo puede eliminar grants de una única parte.
 IF revoking THEN
  IF EXISTS(SELECT k.v FROM jsonb_array_elements(gs) k(v) EXCEPT SELECT o.v FROM jsonb_array_elements(old->'grants') o(v)) THEN RAISE EXCEPTION 'mandate_revocation';END IF;
  SELECT array_agg(DISTINCT d.v->>'partyId') INTO removed FROM (SELECT o.v FROM jsonb_array_elements(old->'grants') o(v) EXCEPT SELECT k.v FROM jsonb_array_elements(gs) k(v)) d;
  IF removed IS NULL OR cardinality(removed)<>1 THEN RAISE EXCEPTION 'mandate_revocation';END IF;
  actors:=removed;
 END IF;
 -- Titulares antes del cambio; nunca los nuevos ni antiguos delegados por su sola calidad.
 ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,t+1,pr.head+1);
 INSERT INTO gf_fin.revision_policy VALUES(w,j,a,x) ON CONFLICT(workspace_id,project_id,agreement_id) DO UPDATE SET body=EXCLUDED.body;
 DELETE FROM gf_fin.revision_grant z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 INSERT INTO gf_fin.revision_grant(workspace_id,project_id,agreement_id,party_id,actor_id,grant_id,valid_from,valid_until,action)
 SELECT w,j,a,gf_fin.ident_field(z.g,'partyId'),gf_fin.ident_field(z.g,'actorId'),gf_fin.ident_field(z.g,'grantId'),gf_fin.num(z.g,'validFrom'),gf_fin.num(z.g,'validUntil'),gf_fin.str(z.g,'action') FROM jsonb_array_elements(gs) z(g);
 RETURN jsonb_build_object('before',old,'after',x,'consents',ev);
END $$;
CREATE OR REPLACE FUNCTION gf_fin.eligibility_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE t gf_fin.u64:=gf_fin.num(p,'at'); x jsonb:=p->'after'; a gf_fin.agreement%ROWTYPE; target gf_fin.ident; cats jsonb; rels jsonb; item jsonb; old jsonb; nc integer; nr integer; oc integer; ore integer; actors text[]; ev jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','targetId','after']);
 IF pr.profile<>'dual-adaptive/v2' OR pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<pr.valid_until) THEN RAISE EXCEPTION 'eligibility_profile_or_project';END IF;
 target:=gf_fin.ident_field(p,'targetId');
 SELECT * INTO a FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 IF NOT FOUND OR NOT(a.valid_from<=t AND t<a.valid_until) THEN RAISE EXCEPTION 'agreement_window';END IF;
 PERFORM gf_fin.fields(x,ARRAY['version','evidenceId','validFrom','validUntil','totalLimit','categories','relations']);
 IF gf_fin.num(x,'version')::gf_fin.u64<>a.version+1 OR gf_fin.ident_field(x,'evidenceId')=a.evidence_id OR gf_fin.num(x,'validFrom')<>a.valid_from OR gf_fin.num(x,'validUntil')<>a.valid_until OR gf_fin.num(x,'totalLimit')<>a.total_limit THEN RAISE EXCEPTION 'eligibility_successor';END IF;
 cats:=gf_fin.arr(x,'categories',8192);rels:=gf_fin.arr(x,'relations',8192);nc:=jsonb_array_length(cats);nr:=jsonb_array_length(rels);
 -- Parse all values before any financial effect. No dynamic SQL.
 FOR item IN SELECT value FROM jsonb_array_elements(cats) LOOP
  PERFORM gf_fin.fields(item,ARRAY['categoryId','limit']);PERFORM gf_fin.ident_field(item,'categoryId'),gf_fin.num(item,'limit');
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(rels) LOOP
  PERFORM gf_fin.fields(item,ARRAY['needId','limit']);PERFORM gf_fin.ident_field(item,'needId'),gf_fin.num(item,'limit');
 END LOOP;
 IF (SELECT count(DISTINCT z->>'categoryId') FROM jsonb_array_elements(cats) z)<>nc OR (SELECT count(DISTINCT z->>'needId') FROM jsonb_array_elements(rels) z)<>nr THEN RAISE EXCEPTION 'duplicate_scope';END IF;
 SELECT count(*) INTO oc FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 SELECT count(*) INTO ore FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 IF nc<oc OR nr<ore OR (nc=oc AND nr=ore) THEN RAISE EXCEPTION 'eligibility_no_expansion';END IF;
 IF (SELECT count(*) FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j)+nc-oc>8192 OR (SELECT count(*) FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j)+nr-ore>8192 THEN RAISE EXCEPTION 'scope_capacity';END IF;
 IF EXISTS(SELECT z.category_id::text,z.maximum::numeric FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target
           EXCEPT SELECT c->>'categoryId',(c->>'limit')::numeric FROM jsonb_array_elements(cats) c)
    OR EXISTS(SELECT z.need_id::text,z.maximum::numeric FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target
           EXCEPT SELECT n->>'needId',(n->>'limit')::numeric FROM jsonb_array_elements(rels) n) THEN RAISE EXCEPTION 'eligibility_existing_maximum';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(rels) n
   LEFT JOIN gf_fin.need z ON z.workspace_id=w AND z.project_id=j AND z.need_id=n->>'needId'
   LEFT JOIN jsonb_array_elements(cats) c ON c->>'categoryId'=z.category_id
   WHERE z.need_id IS NULL OR c IS NULL) THEN RAISE EXCEPTION 'eligibility_need_scope';END IF;
 old:=jsonb_build_object('version',a.version::text,'evidenceId',a.evidence_id,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text,'totalLimit',a.total_limit::text,'spent',a.spent::text,
 'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('categoryId',z.category_id,'limit',z.maximum::text,'spent',z.spent::text) ORDER BY z.category_id) FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target),'[]'::jsonb),
 'relations',coalesce((SELECT jsonb_agg(jsonb_build_object('needId',z.need_id,'categoryId',z.category_id,'limit',z.maximum::text,'spent',z.spent::text) ORDER BY z.need_id) FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target),'[]'::jsonb));
 IF p->>'operation'='ReviseEligibilityDelegated' THEN actors:=gf_fin.mandate_actors(w,j,target,t,'ReviseAgreementEligibility');ELSE actors:=gf_fin.direct_parties(w,j,target);END IF;
 PERFORM gf_fin.mark_evidence(w,j,gf_fin.ident_field(x,'evidenceId'));
 ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,t+1,pr.head+1);
 INSERT INTO gf_fin.category_limit(workspace_id,project_id,agreement_id,category_id,maximum)
 SELECT w,j,target,(c->>'categoryId')::gf_fin.ident,(c->>'limit')::gf_fin.u256 FROM jsonb_array_elements(cats) c WHERE NOT EXISTS(SELECT 1 FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target AND z.category_id=c->>'categoryId');
 INSERT INTO gf_fin.need_limit(workspace_id,project_id,agreement_id,need_id,category_id,maximum)
 SELECT w,j,target,z.need_id,z.category_id,(n->>'limit')::gf_fin.u256 FROM jsonb_array_elements(rels) n JOIN gf_fin.need z ON z.workspace_id=w AND z.project_id=j AND z.need_id=n->>'needId' WHERE NOT EXISTS(SELECT 1 FROM gf_fin.need_limit k WHERE k.workspace_id=w AND k.project_id=j AND k.agreement_id=target AND k.need_id=z.need_id);
 UPDATE gf_fin.agreement z SET version=gf_fin.num(x,'version'),evidence_id=gf_fin.ident_field(x,'evidenceId') WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 RETURN jsonb_build_object('before',old,'after',x,'consents',ev);
END $$;
CREATE OR REPLACE FUNCTION gf_fin.eligibility_status_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE t numeric:=gf_fin.num(p,'at');x jsonb:=p->'after';target gf_fin.ident;a gf_fin.agreement%ROWTYPE;actors text[];ev jsonb;
 cats text[]; rels text[]; oc text[]; ore text[]; bundle_id gf_fin.ident; old jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','targetId','after']);
 IF pr.profile<>'dual-adaptive/v2' OR pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<pr.valid_until) THEN RAISE EXCEPTION 'eligibility_status_profile_or_project';END IF;
 target:=gf_fin.ident_field(p,'targetId');
 SELECT * INTO a FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 IF NOT FOUND OR NOT(a.valid_from<=t AND t<a.valid_until) THEN RAISE EXCEPTION 'agreement_window';END IF;
 PERFORM gf_fin.fields(x,ARRAY['version','evidenceId','validFrom','validUntil','disabledCategories','disabledNeeds']);
 bundle_id:=gf_fin.ident_field(x,'evidenceId');
 IF gf_fin.num(x,'version')::gf_fin.u64<>a.version+1 OR bundle_id=a.evidence_id OR gf_fin.num(x,'validFrom')<>a.valid_from OR gf_fin.num(x,'validUntil')<>a.valid_until THEN RAISE EXCEPTION 'eligibility_status_successor';END IF;
 -- Canonicalización por orden ASCII, no collation de instalación.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(gf_fin.arr(x,'disabledCategories',8192)) z(v) WHERE jsonb_typeof(v)<>'string') OR EXISTS(SELECT 1 FROM jsonb_array_elements(gf_fin.arr(x,'disabledNeeds',8192)) z(v) WHERE jsonb_typeof(v)<>'string') THEN RAISE EXCEPTION 'eligibility_status_ids';END IF;
 SELECT coalesce(array_agg((v::gf_fin.ident)::text ORDER BY ord),'{}'::text[]) INTO cats FROM jsonb_array_elements_text(x->'disabledCategories') WITH ORDINALITY z(v,ord);
 SELECT coalesce(array_agg((v::gf_fin.ident)::text ORDER BY ord),'{}'::text[]) INTO rels FROM jsonb_array_elements_text(x->'disabledNeeds') WITH ORDINALITY z(v,ord);
 IF cats IS DISTINCT FROM ARRAY(SELECT DISTINCT v COLLATE "C" FROM unnest(cats) v ORDER BY 1) OR rels IS DISTINCT FROM ARRAY(SELECT DISTINCT v COLLATE "C" FROM unnest(rels) v ORDER BY 1) THEN RAISE EXCEPTION 'eligibility_status_order';END IF;
 IF cardinality(cats)>=(SELECT count(*) FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target)
 OR EXISTS(SELECT unnest(cats) EXCEPT SELECT z.category_id::text FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target)
 OR EXISTS(SELECT unnest(rels) EXCEPT SELECT z.need_id::text FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target) THEN RAISE EXCEPTION 'eligibility_status_scope';END IF;
 SELECT coalesce(array_agg(z.category_id::text ORDER BY z.category_id::text COLLATE "C"),'{}'::text[]) INTO oc FROM gf_fin.disabled_category z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 SELECT coalesce(array_agg(z.need_id::text ORDER BY z.need_id::text COLLATE "C"),'{}'::text[]) INTO ore FROM gf_fin.disabled_need z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 IF oc=cats AND ore=rels THEN RAISE EXCEPTION 'eligibility_status_no_change';END IF;
 old:=jsonb_build_object('version',a.version::text,'evidenceId',a.evidence_id,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text,'disabledCategories',to_jsonb(oc),'disabledNeeds',to_jsonb(ore));
 IF p->>'operation'='ReviseEligibilityStatusDelegated' THEN actors:=gf_fin.mandate_actors(w,j,target,t,'ReviseAgreementEligibilityStatus');ELSE actors:=gf_fin.direct_parties(w,j,target);END IF;
 PERFORM gf_fin.mark_evidence(w,j,bundle_id);
 ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,t+1,pr.head+1);
 -- Sólo se modifican filas del conjunto diferencial, nunca máximos ni acumulados.
 DELETE FROM gf_fin.disabled_category z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target AND NOT EXISTS(SELECT 1 FROM unnest(cats) AS k(id) WHERE k.id=z.category_id::text);
 DELETE FROM gf_fin.disabled_need z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target AND NOT EXISTS(SELECT 1 FROM unnest(rels) AS k(id) WHERE k.id=z.need_id::text);
 INSERT INTO gf_fin.disabled_category SELECT w,j,target,v::gf_fin.ident FROM unnest(cats) v ON CONFLICT DO NOTHING;
 INSERT INTO gf_fin.disabled_need SELECT w,j,target,v::gf_fin.ident FROM unnest(rels) v ON CONFLICT DO NOTHING;
 UPDATE gf_fin.agreement z SET version=gf_fin.num(x,'version'),evidence_id=bundle_id WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 RETURN jsonb_build_object('before',old,'after',x,'consents',ev);
END $$;
CREATE OR REPLACE FUNCTION gf_fin.transition_time(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project) RETURNS gf_fin.u64 LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog,pg_temp AS $$
DECLARE a gf_fin.u64;t gf_fin.u64:=gf_fin.num(p,'at');op text:=gf_fin.str(p,'operation');x jsonb:=p->'after';n gf_fin.need%ROWTYPE;ag gf_fin.agreement%ROWTYPE;aid gf_fin.ident;
BEGIN
 IF NOT gf_fin.is_runtime() THEN RETURN NULL;END IF;
 IF op='Settle' THEN
  a:=gf_fin.now_ms();IF NOT(t<=a AND a<gf_fin.num(p,'validUntil')) THEN RAISE EXCEPTION 'server_settlement_window';END IF;
  -- settle_effects comprueba íntegro [t,validUntil), que contiene a.
  RETURN a;
 END IF;
 a:=gf_fin.point_time(t);
 IF op IN ('ReviseRate','ReviseValuation','ReviseAuthorization','ReviseAgreement','ReviseAgreementDirect','ReviseEligibility','ReviseEligibilityStatus','ReviseEligibilityDelegated','ReviseEligibilityStatusDelegated','ReviseRule','ReviseDelegation','RevokeDelegation') THEN
  IF NOT(pr.valid_from<=a AND a<pr.valid_until) THEN RAISE EXCEPTION 'server_project_window';END IF;
  IF op IN ('ReviseValuation','ReviseAuthorization') THEN
   SELECT * INTO n FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=gf_fin.ident_field(p,'targetId');
   IF NOT FOUND OR NOT gf_fin.window_ok(n.valuation,a,a+1) OR (op='ReviseAuthorization' AND NOT gf_fin.window_ok(n.authorization_body,a,a+1)) THEN RAISE EXCEPTION 'server_need_window';END IF;
  END IF;
  IF op IN ('ReviseAgreement','ReviseAgreementDirect','ReviseEligibility','ReviseEligibilityStatus','ReviseEligibilityDelegated','ReviseEligibilityStatusDelegated','ReviseDelegation','RevokeDelegation','ReviseRule') THEN
   IF op='ReviseRule' THEN SELECT r.agreement_id INTO aid FROM gf_fin.financial_rule r WHERE r.workspace_id=w AND r.project_id=j AND r.rule_id=gf_fin.ident_field(p,'targetId');ELSE aid:=gf_fin.ident_field(p,'targetId');END IF;
   SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=aid;
   IF NOT FOUND OR NOT(ag.valid_from<=a AND a<ag.valid_until) THEN RAISE EXCEPTION 'server_agreement_window';END IF;
   IF op='ReviseAgreement' AND gf_fin.revision_actors(w,j,aid,t) IS DISTINCT FROM gf_fin.revision_actors(w,j,aid,a) THEN RAISE EXCEPTION 'server_revision_authority';END IF;
   IF op='ReviseEligibilityDelegated' AND gf_fin.mandate_actors(w,j,aid,t,'ReviseAgreementEligibility') IS DISTINCT FROM gf_fin.mandate_actors(w,j,aid,a,'ReviseAgreementEligibility') THEN RAISE EXCEPTION 'server_revision_authority';END IF;
   IF op='ReviseEligibilityStatusDelegated' AND gf_fin.mandate_actors(w,j,aid,t,'ReviseAgreementEligibilityStatus') IS DISTINCT FROM gf_fin.mandate_actors(w,j,aid,a,'ReviseAgreementEligibilityStatus') THEN RAISE EXCEPTION 'server_revision_authority';END IF;
  END IF;
  IF op<>'RevokeDelegation' AND NOT gf_fin.window_ok(CASE WHEN op='ReviseRule' THEN x->'rule' ELSE x END,a,a+1) THEN RAISE EXCEPTION 'server_successor_window';END IF;
 END IF;
 -- BeginClosing/RetireCommitment sólo pueden quedar habilitados por un vencimiento
 -- ya alcanzado en t; a>=t. El consentimiento temprano sigue exigido si corresponde.
 RETURN a;
END $$;
CREATE OR REPLACE FUNCTION gf_fin.apply_transition(p jsonb,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident;req gf_fin.ident;op text;t gf_fin.u64;pr gf_fin.project%ROWTYPE;rc gf_fin.receipt%ROWTYPE;eff jsonb;result jsonb;bundle jsonb;ord gf_fin.ident; accepted gf_fin.u64;
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR octet_length(p::text)>65536 OR jsonb_typeof(ids) IS DISTINCT FROM 'array' OR jsonb_array_length(ids)>512 OR octet_length(ids::text)>70000 THEN RAISE EXCEPTION 'transition_shape';END IF;
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');req:=gf_fin.ident_field(p,'requestId');op:=gf_fin.str(p,'operation');t:=gf_fin.num(p,'at');
 PERFORM gf_fin.require_grant(w,'Execute',gf_fin.ident_field(p,'executorId'));
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR NOT pr.terms_ready THEN RAISE EXCEPTION 'terms_required';END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 bundle:=jsonb_build_object('command',p,'consentIds',ids);
 SELECT * INTO rc FROM gf_fin.receipt z WHERE z.workspace_id=w AND z.project_id=j AND z.login_name=gf_fin.caller(w) AND z.request_id=req;
 IF FOUND THEN IF rc.command<>bundle THEN RAISE EXCEPTION 'idempotency_conflict';END IF;RETURN rc.result;END IF;
 IF pr.head<>gf_fin.num(p,'expectedHead') OR t<pr.last_at OR pr.phase='Closed' OR (pr.head>=20000 AND op NOT IN ('BeginClosing','RetireCommitment','FinishClosing')) THEN RAISE EXCEPTION 'head_time_phase';END IF;
 accepted:=gf_fin.transition_time(w,j,p,pr);IF accepted IS NOT NULL THEN PERFORM set_config('gf.fin_accepted_at',accepted::text,true);END IF;
 IF op='Settle' THEN
  -- Validación independiente de elegibilidad sobre las líneas concretas bajo lock de proyecto.
  IF pr.profile='dual-adaptive/v2' AND EXISTS(
   SELECT 1 FROM jsonb_array_elements(gf_fin.arr(p,'lines',16)) l(v)
   JOIN gf_fin.commitment c ON c.workspace_id=w AND c.project_id=j AND c.commitment_id=gf_fin.ident_field(l.v,'commitmentId')
   JOIN gf_fin.need n ON n.workspace_id=w AND n.project_id=j AND n.need_id=gf_fin.ident_field(l.v,'needId')
   WHERE EXISTS(SELECT 1 FROM gf_fin.disabled_category z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=c.agreement_id AND z.category_id=n.category_id)
      OR EXISTS(SELECT 1 FROM gf_fin.disabled_need z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=c.agreement_id AND z.need_id=n.need_id)
  ) THEN RAISE EXCEPTION 'ineligible';END IF;
  ord:=gf_fin.ident_field(p,'orderId');eff:=gf_fin.settle_effects(w,j,p,pr,ids);
 ELSIF op IN ('ReviseRate','ReviseAgreement','ReviseValuation','ReviseAuthorization','ReviseAgreementDirect') THEN eff:=gf_fin.revision_effects(w,j,p,pr,ids);
 ELSIF op IN ('ReviseEligibilityStatus','ReviseEligibilityStatusDelegated') THEN eff:=gf_fin.eligibility_status_effects(w,j,p,pr,ids);
 ELSIF op IN ('ReviseEligibility','ReviseEligibilityDelegated') THEN eff:=gf_fin.eligibility_effects(w,j,p,pr,ids);
 ELSIF op='ReviseRule' THEN eff:=gf_fin.rule_revision_effects(w,j,p,pr,ids);
 ELSIF op IN ('ReviseDelegation','RevokeDelegation') THEN eff:=gf_fin.delegation_effects(w,j,p,pr,ids);
 ELSE eff:=gf_fin.lifecycle_effects(w,j,p,pr,ids);END IF;
 IF accepted IS NOT NULL THEN eff:=eff||jsonb_build_object('acceptedAt',accepted::text);END IF;
 UPDATE gf_fin.project z SET head=pr.head+1,last_at=t WHERE z.workspace_id=w AND z.project_id=j;
 INSERT INTO gf_fin.transition VALUES(w,j,pr.head+1,op,t,ord,p,eff->'consents',eff-'consents');
 result:=jsonb_build_object('status','Accounted','workspaceId',w,'projectId',j,'operation',op,'predecessor',pr.head::text,'successor',(pr.head+1)::text,'institutionalAccounting',true,'externalTransfer',false,'effects',eff);
 INSERT INTO gf_fin.receipt(workspace_id,project_id,login_name,request_id,command,result) VALUES(w,j,gf_fin.caller(w),req,bundle,result);
 RETURN result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
COMMIT;
