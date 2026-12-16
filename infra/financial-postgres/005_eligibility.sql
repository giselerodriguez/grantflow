-- CORE-12A: migración aditiva candidata sobre 004; no migra proyectos v1.
-- Sólo laboratorio hasta acreditar SQL y la frontera institucional de 12B.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
ALTER TABLE gf_fin.project DROP CONSTRAINT project_profile_check, DROP CONSTRAINT project_asset_id_check;
ALTER TABLE gf_fin.project ADD CONSTRAINT project_profile_asset_check CHECK((profile='dual-adaptive/v1' AND asset_id='lovelace') OR (profile='dual-adaptive/v2' AND length(asset_id) BETWEEN 1 AND 128 AND asset_id !~ '[^A-Za-z0-9._:-]'));
ALTER TABLE gf_fin.attestation DROP CONSTRAINT attestation_asset_id_check;
ALTER TABLE gf_fin.attestation ADD CONSTRAINT attestation_asset_id_check CHECK(length(asset_id) BETWEEN 1 AND 128 AND asset_id !~ '[^A-Za-z0-9._:-]');
-- La pertenencia del activo se verifica también al acreditar; aplicar ingreso
-- mantiene su comprobación independiente de 004.
CREATE FUNCTION gf_fin.attestation_asset_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.project z WHERE z.workspace_id=NEW.workspace_id AND z.project_id=NEW.project_id AND z.asset_id=NEW.asset_id) THEN RAISE EXCEPTION 'income_asset';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER attestation_asset BEFORE INSERT ON gf_fin.attestation FOR EACH ROW EXECUTE FUNCTION gf_fin.attestation_asset_guard();
CREATE FUNCTION gf_fin.open_capital_project_v2(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; a gf_fin.ident; f gf_fin.ident; t gf_fin.u64; vf gf_fin.u64; vu gf_fin.u64; af gf_fin.u64; au gf_fin.u64; accepted gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','openerId','currencyId','unitId','assetId','Q','at','validFrom','validUntil','agreementId','funderId','agreementEvidenceId','agreementValidFrom','agreementValidUntil','totalLimit']);
 w:=gf_fin.ident_field(p,'workspaceId'); j:=gf_fin.ident_field(p,'projectId'); a:=gf_fin.ident_field(p,'agreementId'); f:=gf_fin.ident_field(p,'funderId');
 PERFORM gf_fin.require_grant(w,'Configure',gf_fin.ident_field(p,'openerId'));
 t:=gf_fin.num(p,'at'); vf:=gf_fin.num(p,'validFrom'); vu:=gf_fin.num(p,'validUntil'); af:=gf_fin.num(p,'agreementValidFrom'); au:=gf_fin.num(p,'agreementValidUntil');
 IF NOT(vf<=t AND t<vu AND af<=t AND t<au) THEN RAISE EXCEPTION 'window'; END IF;
 IF gf_fin.is_runtime() THEN accepted:=gf_fin.point_time(t);IF NOT(vf<=accepted AND accepted<vu AND af<=accepted AND accepted<au) THEN RAISE EXCEPTION 'server_open_window';END IF;END IF;
 INSERT INTO gf_fin.project(workspace_id,project_id,profile,currency_id,budget_unit_id,asset_id,quantum,valid_from,valid_until,last_at,clock_mode)
 VALUES(w,j,'dual-adaptive/v2',gf_fin.ident_field(p,'currencyId'),gf_fin.ident_field(p,'unitId'),gf_fin.ident_field(p,'assetId'),gf_fin.num(p,'Q'),vf,vu,t,CASE WHEN gf_fin.is_runtime() THEN 'Server' ELSE 'Logical' END);
 INSERT INTO gf_fin.agreement(workspace_id,project_id,agreement_id,funder_id,version,evidence_id,valid_from,valid_until,total_limit)
 VALUES(w,j,a,f,1,gf_fin.ident_field(p,'agreementEvidenceId'),af,au,gf_fin.num(p,'totalLimit'));
 RETURN jsonb_build_object('status','Configured','head','0','financialExecution',false)||CASE WHEN accepted IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('acceptedAt',accepted::text) END;
END $$;
CREATE FUNCTION gf_fin.eligibility_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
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
 actors:=gf_fin.direct_parties(w,j,target);
 PERFORM gf_fin.mark_evidence(w,j,gf_fin.ident_field(x,'evidenceId'));
 ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,t+1,pr.head+1);
 INSERT INTO gf_fin.category_limit(workspace_id,project_id,agreement_id,category_id,maximum)
 SELECT w,j,target,(c->>'categoryId')::gf_fin.ident,(c->>'limit')::gf_fin.u256 FROM jsonb_array_elements(cats) c WHERE NOT EXISTS(SELECT 1 FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target AND z.category_id=c->>'categoryId');
 INSERT INTO gf_fin.need_limit(workspace_id,project_id,agreement_id,need_id,category_id,maximum)
 SELECT w,j,target,z.need_id,z.category_id,(n->>'limit')::gf_fin.u256 FROM jsonb_array_elements(rels) n JOIN gf_fin.need z ON z.workspace_id=w AND z.project_id=j AND z.need_id=n->>'needId' WHERE NOT EXISTS(SELECT 1 FROM gf_fin.need_limit k WHERE k.workspace_id=w AND k.project_id=j AND k.agreement_id=target AND k.need_id=z.need_id);
 UPDATE gf_fin.agreement z SET version=gf_fin.num(x,'version'),evidence_id=gf_fin.ident_field(x,'evidenceId') WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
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
 IF op IN ('ReviseRate','ReviseValuation','ReviseAuthorization','ReviseAgreement','ReviseEligibility','ReviseRule','ReviseDelegation') THEN
  IF NOT(pr.valid_from<=a AND a<pr.valid_until) THEN RAISE EXCEPTION 'server_project_window';END IF;
  IF op IN ('ReviseValuation','ReviseAuthorization') THEN
   SELECT * INTO n FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=gf_fin.ident_field(p,'targetId');
   IF NOT FOUND OR NOT gf_fin.window_ok(n.valuation,a,a+1) OR (op='ReviseAuthorization' AND NOT gf_fin.window_ok(n.authorization_body,a,a+1)) THEN RAISE EXCEPTION 'server_need_window';END IF;
  END IF;
  IF op IN ('ReviseAgreement','ReviseEligibility','ReviseDelegation','ReviseRule') THEN
   IF op='ReviseRule' THEN SELECT r.agreement_id INTO aid FROM gf_fin.financial_rule r WHERE r.workspace_id=w AND r.project_id=j AND r.rule_id=gf_fin.ident_field(p,'targetId');ELSE aid:=gf_fin.ident_field(p,'targetId');END IF;
   SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=aid;
   IF NOT FOUND OR NOT(ag.valid_from<=a AND a<ag.valid_until) THEN RAISE EXCEPTION 'server_agreement_window';END IF;
   IF op='ReviseAgreement' AND gf_fin.revision_actors(w,j,aid,t) IS DISTINCT FROM gf_fin.revision_actors(w,j,aid,a) THEN RAISE EXCEPTION 'server_revision_authority';END IF;
  END IF;
  IF NOT gf_fin.window_ok(CASE WHEN op='ReviseRule' THEN x->'rule' ELSE x END,a,a+1) THEN RAISE EXCEPTION 'server_successor_window';END IF;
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
 IF op='Settle' THEN ord:=gf_fin.ident_field(p,'orderId');eff:=gf_fin.settle_effects(w,j,p,pr,ids);
 ELSIF op IN ('ReviseRate','ReviseAgreement','ReviseValuation','ReviseAuthorization') THEN eff:=gf_fin.revision_effects(w,j,p,pr,ids);
 ELSIF op='ReviseEligibility' THEN eff:=gf_fin.eligibility_effects(w,j,p,pr,ids);
 ELSIF op='ReviseRule' THEN eff:=gf_fin.rule_revision_effects(w,j,p,pr,ids);
 ELSIF op='ReviseDelegation' THEN eff:=gf_fin.delegation_effects(w,j,p,pr,ids);
 ELSE eff:=gf_fin.lifecycle_effects(w,j,p,pr,ids);END IF;
 IF accepted IS NOT NULL THEN eff:=eff||jsonb_build_object('acceptedAt',accepted::text);END IF;
 UPDATE gf_fin.project z SET head=pr.head+1,last_at=t WHERE z.workspace_id=w AND z.project_id=j;
 INSERT INTO gf_fin.transition VALUES(w,j,pr.head+1,op,t,ord,p,eff->'consents',eff-'consents');
 result:=jsonb_build_object('status','Accounted','workspaceId',w,'projectId',j,'operation',op,'predecessor',pr.head::text,'successor',(pr.head+1)::text,'institutionalAccounting',true,'externalTransfer',false,'effects',eff);
 INSERT INTO gf_fin.receipt(workspace_id,project_id,login_name,request_id,command,result) VALUES(w,j,gf_fin.caller(w),req,bundle,result);
 RETURN result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.open_capital_project_v2(jsonb) TO gf_fin_config;
COMMIT;
