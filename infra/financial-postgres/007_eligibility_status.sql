-- CORE-12A: habilitación independiente de máximos; conserva filas históricas.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE TABLE gf_fin.disabled_category (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL,
 agreement_id gf_fin.ident NOT NULL, category_id gf_fin.ident NOT NULL,
 PRIMARY KEY(workspace_id,project_id,agreement_id,category_id),
 FOREIGN KEY(workspace_id,project_id,agreement_id,category_id) REFERENCES gf_fin.category_limit);
CREATE TABLE gf_fin.disabled_need (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL,
 agreement_id gf_fin.ident NOT NULL, need_id gf_fin.ident NOT NULL,
 PRIMARY KEY(workspace_id,project_id,agreement_id,need_id),
 FOREIGN KEY(workspace_id,project_id,agreement_id,need_id) REFERENCES gf_fin.need_limit);
REVOKE ALL ON gf_fin.disabled_category,gf_fin.disabled_need FROM PUBLIC;
-- Sólo owner y funciones internas. No se otorgan permisos de tabla a los pools.
CREATE FUNCTION gf_fin.eligibility_restrictions(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('agreementId',a,'disabledCategories',coalesce(cats,'[]'::jsonb),'disabledNeeds',coalesce(needs,'[]'::jsonb)) ORDER BY a COLLATE "C"),'[]'::jsonb)
 FROM (SELECT agreement_id::text AS a,jsonb_agg(category_id::text ORDER BY category_id::text COLLATE "C") AS cats FROM gf_fin.disabled_category WHERE workspace_id=w AND project_id=j GROUP BY agreement_id) c
 FULL JOIN (SELECT agreement_id::text AS a,jsonb_agg(need_id::text ORDER BY need_id::text COLLATE "C") AS needs FROM gf_fin.disabled_need WHERE workspace_id=w AND project_id=j GROUP BY agreement_id) n USING(a)
$$;
CREATE FUNCTION gf_fin.eligibility_status_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb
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
 actors:=gf_fin.direct_parties(w,j,target);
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
CREATE OR REPLACE FUNCTION gf_fin.revision_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE op text:=gf_fin.str(p,'operation');t numeric:=gf_fin.num(p,'at');x jsonb:=p->'after';old jsonb;actors text[];ev jsonb;rt gf_fin.rate_current%ROWTYPE;n gf_fin.need%ROWTYPE;a gf_fin.agreement%ROWTYPE;v gf_fin.u256;target gf_fin.ident;k gf_fin.u256;item jsonb;before_scopes jsonb;new_scopes jsonb;ct gf_fin.category_limit%ROWTYPE;nl gf_fin.need_limit%ROWTYPE;seen text[]:='{}';
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','targetId','after']);target:=gf_fin.ident_field(p,'targetId');
 IF pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<pr.valid_until) THEN RAISE EXCEPTION 'revision_project';END IF;
 IF op='ReviseRate' THEN
  SELECT * INTO rt FROM gf_fin.rate_current z WHERE z.workspace_id=w AND z.project_id=j;old:=rt.body;k:=gf_fin.factor(x,pr.quantum);
  IF NOT FOUND OR target<>gf_fin.ident_field(old,'rateId') OR x->'rateId' IS DISTINCT FROM old->'rateId'  OR x->'authorityId' IS DISTINCT FROM old->'authorityId' THEN RAISE EXCEPTION 'rate_identity';END IF;
  IF gf_fin.num(x,'validFrom')<>t OR gf_fin.num(x,'validUntil')>pr.valid_until THEN RAISE EXCEPTION 'rate_successor_window';END IF;
  actors:=ARRAY[gf_fin.ident_field(old,'authorityId')::text];
 ELSIF op IN ('ReviseValuation','ReviseAuthorization') THEN
  SELECT * INTO n FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=target;IF NOT FOUND THEN RAISE EXCEPTION 'need';END IF;
  IF op='ReviseValuation' THEN old:=n.valuation;PERFORM gf_fin.check_valuation(x);actors:=ARRAY[n.valuation_authority::text];
  ELSE old:=n.authorization_body;PERFORM gf_fin.check_authorization(x,n.valuation);IF NOT gf_fin.window_ok(n.valuation,t,t+1) THEN RAISE EXCEPTION 'valuation_expired';END IF;actors:=ARRAY[n.authorization_authority::text];END IF;
  IF NOT gf_fin.window_ok(old,t,t+1) OR gf_fin.num(x,'validFrom')<>t OR gf_fin.num(x,'validUntil')>gf_fin.num(old,'validUntil') THEN RAISE EXCEPTION 'need_successor_window';END IF;
 ELSIF op IN ('ReviseAgreement','ReviseAgreementDirect') THEN
  SELECT * INTO a FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
  IF NOT FOUND OR NOT(a.valid_from<=t AND t<a.valid_until) THEN RAISE EXCEPTION 'agreement_window';END IF;
  PERFORM gf_fin.fields(x,ARRAY['version','evidenceId','validFrom','validUntil','totalLimit','categories','relations']);PERFORM gf_fin.num(x,'totalLimit');
  -- No cambia identidad, categoría ni vigencia del acuerdo en este corte; conserva consumos.
  IF gf_fin.num(x,'validFrom')<>a.valid_from OR gf_fin.num(x,'validUntil')<>a.valid_until THEN RAISE EXCEPTION 'agreement_window_change';END IF;
  old:=jsonb_build_object('version',a.version::text,'evidenceId',a.evidence_id,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text,'totalLimit',a.total_limit::text);
  IF op='ReviseAgreementDirect' THEN
   IF pr.profile<>'dual-adaptive/v2' THEN RAISE EXCEPTION 'direct_maximum_profile';END IF;
   actors:=gf_fin.direct_parties(w,j,target);
  ELSE actors:=gf_fin.revision_actors(w,j,target,t);END IF;
  SELECT jsonb_build_object('categories',coalesce((SELECT jsonb_agg(jsonb_build_object('categoryId',z.category_id,'limit',z.maximum::text,'spent',z.spent::text) ORDER BY z.category_id) FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target),'[]'::jsonb),'relations',coalesce((SELECT jsonb_agg(jsonb_build_object('needId',z.need_id,'limit',z.maximum::text,'spent',z.spent::text) ORDER BY z.need_id) FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target),'[]'::jsonb)) INTO before_scopes;
  old:=old||before_scopes||jsonb_build_object('policy',(SELECT z.body FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target));
  IF jsonb_array_length(gf_fin.arr(x,'categories',8192))<>jsonb_array_length(before_scopes->'categories') OR jsonb_array_length(gf_fin.arr(x,'relations',8192))<>jsonb_array_length(before_scopes->'relations') THEN RAISE EXCEPTION 'scope_change';END IF;
 ELSE RAISE EXCEPTION 'revision_operation';END IF;
 IF gf_fin.num(x,'version')::gf_fin.u64<>gf_fin.num(old,'version')+1 OR NOT gf_fin.window_ok(x,t,t+1) OR gf_fin.ident_field(x,'evidenceId')=gf_fin.ident_field(old,'evidenceId') THEN RAISE EXCEPTION 'revision_version_window';END IF;
 PERFORM gf_fin.mark_evidence(w,j,gf_fin.ident_field(x,'evidenceId'));
 ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,t+1,pr.head+1);
 IF op='ReviseRate' THEN UPDATE gf_fin.rate_current z SET body=x,factor=k WHERE z.workspace_id=w AND z.project_id=j;
 ELSIF op='ReviseValuation' THEN UPDATE gf_fin.need z SET valuation=x WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=target;
 ELSIF op='ReviseAuthorization' THEN UPDATE gf_fin.need z SET authorization_body=x WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=target;
 ELSE
  FOR item IN SELECT value FROM jsonb_array_elements(x->'categories') LOOP
   PERFORM gf_fin.fields(item,ARRAY['categoryId','limit']);IF gf_fin.ident_field(item,'categoryId')=ANY(seen) THEN RAISE EXCEPTION 'duplicate_scope';END IF;seen:=array_append(seen,gf_fin.ident_field(item,'categoryId')::text);
   UPDATE gf_fin.category_limit z SET maximum=gf_fin.num(item,'limit') WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target AND z.category_id=gf_fin.ident_field(item,'categoryId');IF NOT FOUND THEN RAISE EXCEPTION 'scope_change';END IF;
  END LOOP;seen:='{}';
  FOR item IN SELECT value FROM jsonb_array_elements(x->'relations') LOOP
   PERFORM gf_fin.fields(item,ARRAY['needId','limit']);IF gf_fin.ident_field(item,'needId')=ANY(seen) THEN RAISE EXCEPTION 'duplicate_scope';END IF;seen:=array_append(seen,gf_fin.ident_field(item,'needId')::text);
   UPDATE gf_fin.need_limit z SET maximum=gf_fin.num(item,'limit') WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target AND z.need_id=gf_fin.ident_field(item,'needId');IF NOT FOUND THEN RAISE EXCEPTION 'scope_change';END IF;
  END LOOP;
  UPDATE gf_fin.agreement z SET version=gf_fin.num(x,'version'),evidence_id=gf_fin.ident_field(x,'evidenceId'),total_limit=gf_fin.num(x,'totalLimit') WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
 END IF;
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
 IF op IN ('ReviseRate','ReviseValuation','ReviseAuthorization','ReviseAgreement','ReviseAgreementDirect','ReviseEligibility','ReviseEligibilityStatus','ReviseRule','ReviseDelegation') THEN
  IF NOT(pr.valid_from<=a AND a<pr.valid_until) THEN RAISE EXCEPTION 'server_project_window';END IF;
  IF op IN ('ReviseValuation','ReviseAuthorization') THEN
   SELECT * INTO n FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=gf_fin.ident_field(p,'targetId');
   IF NOT FOUND OR NOT gf_fin.window_ok(n.valuation,a,a+1) OR (op='ReviseAuthorization' AND NOT gf_fin.window_ok(n.authorization_body,a,a+1)) THEN RAISE EXCEPTION 'server_need_window';END IF;
  END IF;
  IF op IN ('ReviseAgreement','ReviseAgreementDirect','ReviseEligibility','ReviseEligibilityStatus','ReviseDelegation','ReviseRule') THEN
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
 ELSIF op='ReviseEligibilityStatus' THEN eff:=gf_fin.eligibility_status_effects(w,j,p,pr,ids);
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
CREATE OR REPLACE FUNCTION gf_fin.read_planning(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT jsonb_build_object('workspaceId',p.workspace_id,'projectId',p.project_id,'profile',p.profile,'unitId',p.budget_unit_id,'assetId',p.asset_id,'Q',p.quantum::text,'head',p.head::text,'lastAt',p.last_at::text,'phase',p.phase,'validFrom',p.valid_from::text,'validUntil',p.valid_until::text,
 'rate',(SELECT r.body FROM gf_fin.rate_current r WHERE r.workspace_id=w AND r.project_id=j),
 'commitments',coalesce((SELECT jsonb_agg(jsonb_build_object('commitmentId',c.commitment_id,'agreementId',c.agreement_id,'funderId',c.funder_id,'refundOwnerId',c.refund_owner_id,'version',c.version::text,'status',c.status,'validFrom',c.valid_from::text,'validUntil',c.valid_until::text,'capital',c.capital::text,'disbursed',c.disbursed::text,'returned',c.returned::text,'remaining',c.remaining::text,'recognized',c.recognized::text) ORDER BY c.commitment_id) FROM gf_fin.commitment c WHERE c.workspace_id=w AND c.project_id=j),'[]'::jsonb),
 'agreements',coalesce((SELECT jsonb_agg(jsonb_build_object('agreementId',a.agreement_id,'funderId',a.funder_id,'version',a.version::text,'evidenceId',a.evidence_id,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text,'totalLimit',a.total_limit::text,'spent',a.spent::text) ORDER BY a.agreement_id) FROM gf_fin.agreement a WHERE a.workspace_id=w AND a.project_id=j),'[]'::jsonb),
 'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('agreementId',c.agreement_id,'categoryId',c.category_id,'limit',c.maximum::text,'spent',c.spent::text) ORDER BY c.agreement_id,c.category_id) FROM gf_fin.category_limit c WHERE c.workspace_id=w AND c.project_id=j),'[]'::jsonb),
 'relations',coalesce((SELECT jsonb_agg(jsonb_build_object('agreementId',c.agreement_id,'needId',c.need_id,'categoryId',c.category_id,'limit',c.maximum::text,'spent',c.spent::text) ORDER BY c.agreement_id,c.need_id) FROM gf_fin.need_limit c WHERE c.workspace_id=w AND c.project_id=j),'[]'::jsonb),
 'needs',coalesce((SELECT jsonb_agg(jsonb_build_object('needId',n.need_id,'categoryId',n.category_id,'recipientId',n.recipient_id,'beneficiaryId',n.beneficiary_id,'valuationAuthorityId',n.valuation_authority,'authorizationAuthorityId',n.authorization_authority,'coverage',n.coverage,'paid',n.paid::text,'valuation',n.valuation,'authorization',n.authorization_body) ORDER BY n.need_id) FROM gf_fin.need n WHERE n.workspace_id=w AND n.project_id=j),'[]'::jsonb),
 'rules',coalesce((SELECT jsonb_agg(jsonb_build_object('rule',r.body,'base',jsonb_build_object('baseId',b.base_id,'version',b.version::text,'amount',b.amount::text)) ORDER BY r.rule_id) FROM gf_fin.financial_rule r JOIN gf_fin.rule_base b ON b.workspace_id=r.workspace_id AND b.project_id=r.project_id AND b.base_id=(r.body->>'baseId') AND b.version=(r.body->>'baseVersion')::numeric WHERE r.workspace_id=w AND r.project_id=j),'[]'::jsonb)) || CASE WHEN p.profile='dual-adaptive/v2' THEN jsonb_build_object('eligibilityRestrictions',gf_fin.eligibility_restrictions(w,j)) ELSE '{}'::jsonb END INTO result
 FROM gf_fin.project p WHERE p.workspace_id=w AND p.project_id=j AND p.terms_ready;
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION gf_fin.read_terms(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT jsonb_build_object('head',p.head::text,'lastAt',p.last_at::text,'phase',p.phase,'termsReady',p.terms_ready,'orderCount',p.order_count,'lineCount',p.line_count,
 'rate',(SELECT r.body||jsonb_build_object('k',r.factor::text) FROM gf_fin.rate_current r WHERE r.workspace_id=w AND r.project_id=j),
 'needs',coalesce((SELECT jsonb_agg(jsonb_build_object('needId',n.need_id,'categoryId',n.category_id,'recipientId',n.recipient_id,'beneficiaryId',n.beneficiary_id,'valuationAuthorityId',n.valuation_authority,'authorizationAuthorityId',n.authorization_authority,'coverage',n.coverage,'paid',n.paid::text,'valuation',n.valuation,'authorization',n.authorization_body) ORDER BY n.need_id) FROM gf_fin.need n WHERE n.workspace_id=w AND n.project_id=j),'[]'::jsonb),
 'agreements',coalesce((SELECT jsonb_agg(jsonb_build_object('agreementId',a.agreement_id,'funderId',a.funder_id,'version',a.version::text,'evidenceId',a.evidence_id,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text,'totalLimit',a.total_limit::text,'spent',a.spent::text) ORDER BY a.agreement_id) FROM gf_fin.agreement a WHERE a.workspace_id=w AND a.project_id=j),'[]'::jsonb),
 'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('agreementId',c.agreement_id,'categoryId',c.category_id,'limit',c.maximum::text,'spent',c.spent::text) ORDER BY c.agreement_id,c.category_id) FROM gf_fin.category_limit c WHERE c.workspace_id=w AND c.project_id=j),'[]'::jsonb),
 'relations',coalesce((SELECT jsonb_agg(jsonb_build_object('agreementId',c.agreement_id,'needId',c.need_id,'categoryId',c.category_id,'limit',c.maximum::text,'spent',c.spent::text) ORDER BY c.agreement_id,c.need_id) FROM gf_fin.need_limit c WHERE c.workspace_id=w AND c.project_id=j),'[]'::jsonb),
 'policies',coalesce((SELECT jsonb_agg(r.body ORDER BY r.agreement_id) FROM gf_fin.revision_policy r WHERE r.workspace_id=w AND r.project_id=j),'[]'::jsonb),
 'bases',coalesce((SELECT jsonb_agg(jsonb_build_object('baseId',b.base_id,'version',b.version::text,'amount',b.amount::text) ORDER BY b.base_id,b.version) FROM gf_fin.rule_base b WHERE b.workspace_id=w AND b.project_id=j),'[]'::jsonb),
 'rules',coalesce((SELECT jsonb_agg(r.body||jsonb_build_object('amount',r.amount::text) ORDER BY r.rule_id) FROM gf_fin.financial_rule r WHERE r.workspace_id=w AND r.project_id=j),'[]'::jsonb)) || CASE WHEN p.profile='dual-adaptive/v2' THEN jsonb_build_object('eligibilityRestrictions',gf_fin.eligibility_restrictions(w,j)) ELSE '{}'::jsonb END INTO result
 FROM gf_fin.project p WHERE p.workspace_id=w AND p.project_id=j;RETURN result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
COMMIT;
