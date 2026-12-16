-- CORE-12A: compromiso compartido dentro de un mismo manifiesto.
-- Las versiones iniciales siguen consentidas; sólo avanzan por hijos ya aplicados.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE OR REPLACE FUNCTION gf_fin.partition_descriptor(m jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE x jsonb;l jsonb;k text;v numeric;g integer;ng integer:=0;n integer; prev_c text;prev_n text;cc text;nn text;material text;row_parts text[];rows text[]:='{}';
 keys text[]:=ARRAY['commitmentId','needId','recipientId','amount','recognizedQuanta','commitmentVersion','agreementVersion','agreementEvidenceId','valuationVersion','valuationEvidenceId','authorizationVersion','authorizationEvidenceId'];
BEGIN
 IF octet_length(m::text)>524288 THEN RAISE EXCEPTION 'partition_manifest';END IF;
 PERFORM gf_fin.fields(m,ARRAY['profile','scopeId','projectId','unitId','assetId','at','validUntil','rateVersion','rateEvidenceId','atomicity','lines']);
 IF gf_fin.str(m,'profile')<>'dual-adaptive/v2' OR gf_fin.str(m,'atomicity')<>'Partitionable' OR gf_fin.num(m,'at')::gf_fin.u64>=gf_fin.num(m,'validUntil')::gf_fin.u64 OR gf_fin.num(m,'rateVersion')::gf_fin.u64=0 THEN RAISE EXCEPTION 'partition_manifest';END IF;
 FOREACH k IN ARRAY ARRAY['scopeId','projectId','unitId','assetId','rateEvidenceId'] LOOP PERFORM gf_fin.ident_field(m,k);END LOOP;
 n:=jsonb_array_length(gf_fin.arr(m,'lines',256));IF n<2 THEN RAISE EXCEPTION 'partition_manifest';END IF;
 material:=concat_ws('|','grantflow/partition-plan/v2',m->>'profile',m->>'scopeId',m->>'projectId',m->>'unitId',m->>'assetId',m->>'at',m->>'validUntil',m->>'rateVersion',m->>'rateEvidenceId',m->>'atomicity');
 FOR x IN SELECT value FROM jsonb_array_elements(m->'lines') LOOP
  PERFORM gf_fin.fields(x,ARRAY['partition','line']);v:=gf_fin.num(x,'partition');IF v>255 THEN RAISE EXCEPTION 'partition_manifest';END IF;g:=v::integer;
  IF g>ng THEN RAISE EXCEPTION 'partition_manifest';END IF;IF g=ng THEN ng:=ng+1;END IF;
  l:=x->'line';PERFORM gf_fin.fields(l,keys);row_parts:=ARRAY[x->>'partition'];
  FOREACH k IN ARRAY keys LOOP
   IF k IN ('amount','recognizedQuanta','commitmentVersion','agreementVersion','valuationVersion','authorizationVersion') THEN
    v:=gf_fin.num(l,k);IF v=0 THEN RAISE EXCEPTION 'partition_manifest';END IF;IF k='amount' THEN PERFORM v::gf_fin.u64;END IF;
   ELSE PERFORM gf_fin.ident_field(l,k);END IF;
   row_parts:=array_append(row_parts,l->>k);
  END LOOP;
  cc:=l->>'commitmentId';nn:=l->>'needId';
  IF prev_c IS NOT NULL AND (prev_c COLLATE "C">cc COLLATE "C" OR (prev_c=cc AND prev_n COLLATE "C">=nn COLLATE "C")) THEN RAISE EXCEPTION 'partition_manifest';END IF;
  prev_c:=cc;prev_n:=nn;rows:=array_append(rows,array_to_string(row_parts,'|'));
 END LOOP;
 IF ng<2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'lines') z(row_value) GROUP BY z.row_value->>'partition' HAVING count(*)>16)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'lines') z(row_value) GROUP BY z.row_value->'line'->>'commitmentId' HAVING count(DISTINCT z.row_value->'line'->>'commitmentVersion')>1)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'lines') z(row_value) GROUP BY z.row_value->'line'->>'needId' HAVING count(DISTINCT z.row_value->>'partition')>1) THEN RAISE EXCEPTION 'partition_manifest';END IF;
 RETURN jsonb_build_object('planId','part-v2:'||encode(sha256(convert_to(material||chr(10)||array_to_string(rows,chr(10)),'UTF8')),'hex'),'childCount',ng);
END $$;
-- Versiones efectivas deducidas exclusivamente de hijos aplicados del plan persistido.
-- No depende de GUC, flags del cliente ni de un recorrido del historial global.
CREATE FUNCTION gf_fin.partition_commitment_versions(w gf_fin.ident,j gf_fin.ident,p jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE pid gf_fin.ident; m jsonb; result jsonb; child text; n integer;
BEGIN
 IF p->>'requestId' IS DISTINCT FROM p->>'orderId' OR coalesce(p->>'orderId','') !~ '^part-v2:[0-9a-f]{64}:(0|[1-9][0-9]{0,2})$' THEN RAISE EXCEPTION 'partition_identity';END IF;
 pid:=left(p->>'orderId',72)::gf_fin.ident;child:=split_part(p->>'orderId',':',3);
 SELECT z.manifest INTO m FROM gf_fin.partition_plan z WHERE z.workspace_id=w AND z.project_id=j AND z.plan_id=pid;
 IF NOT FOUND THEN RAISE EXCEPTION 'partition_unregistered';END IF;
 IF p->'lines' IS DISTINCT FROM (SELECT jsonb_agg(x.v->'line' ORDER BY x.ord) FROM jsonb_array_elements(m->'lines') WITH ORDINALITY x(v,ord) WHERE x.v->>'partition'=child) THEN RAISE EXCEPTION 'partition_identity';END IF;
 WITH touched AS (
  SELECT v->>'commitmentId' cid,min(gf_fin.num(v,'commitmentVersion')) base FROM jsonb_array_elements(p->'lines') l(v) GROUP BY 1
 ), members AS (
  SELECT DISTINCT z.v->'line'->>'commitmentId' cid,z.v->>'partition' idx FROM jsonb_array_elements(m->'lines') z(v)
  JOIN touched t ON t.cid=z.v->'line'->>'commitmentId'
 ), applied AS (
  SELECT a.cid,count(*) n FROM members a JOIN gf_fin.transition t ON t.workspace_id=w AND t.project_id=j AND t.order_id=pid||':'||a.idx AND t.operation='Settle' GROUP BY a.cid
 )
 SELECT jsonb_object_agg(t.cid,(t.base+coalesce(a.n,0))::text),count(*) INTO result,n FROM touched t LEFT JOIN applied a USING(cid);
 IF n=0 OR result IS NULL THEN RAISE EXCEPTION 'partition_identity';END IF;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.register_partition_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE m jsonb;q jsonb;c jsonb;d jsonb;w gf_fin.ident;j gf_fin.ident;a gf_fin.ident;pid gf_fin.ident;result jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['actorId','evidenceId','validFrom','validUntil','selection']);q:=p->'selection';m:=q->'manifest';w:=gf_fin.ident_field(m,'scopeId');j:=gf_fin.ident_field(m,'projectId');a:=gf_fin.ident_field(p,'actorId');PERFORM gf_fin.require_grant(w,'Consent',a);
 d:=gf_fin.partition_selection(q);c:=d->'command';pid:=(d->>'planId')::gf_fin.ident;
 -- El manifiesto se vincula antes del sello, bajo el mismo lock de proyecto.
 -- Cualquier rechazo posterior revierte también la inserción.
 PERFORM 1 FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'partition_scope';END IF;
 INSERT INTO gf_fin.partition_plan VALUES(w,j,pid,m,(d->>'childCount')::integer) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM gf_fin.partition_plan z WHERE z.workspace_id=w AND z.project_id=j AND z.plan_id=pid AND z.manifest=m) THEN RAISE EXCEPTION 'partition_identity';END IF;
 result:=gf_fin.register_consent_internal_009((p-'selection')||jsonb_build_object('command',c));
 RETURN result||jsonb_build_object('planId',pid,'orderId',c->>'orderId');
END $$;
CREATE OR REPLACE FUNCTION gf_fin.settlement_binding(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project) RETURNS bytea LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE terms jsonb; rules jsonb; rate jsonb; n integer; touched text[]; versions jsonb;
BEGIN
 IF pr.profile<>'dual-adaptive/v2' OR pr.workspace_id<>w OR pr.project_id<>j OR p->>'operation'<>'Settle' THEN RAISE EXCEPTION 'settlement_binding_scope'; END IF;
 n:=jsonb_array_length(gf_fin.arr(p,'lines',16));
 IF n=0 THEN RAISE EXCEPTION 'settlement_binding_lines'; END IF;
 IF p->>'orderId' LIKE 'part-v2:%' THEN versions:=gf_fin.partition_commitment_versions(w,j,p);END IF;
 SELECT jsonb_agg(jsonb_build_object('commitment',CASE WHEN versions IS NULL THEN to_jsonb(c)-ARRAY['disbursed','returned','remaining','recognized'] ELSE (to_jsonb(c)-ARRAY['disbursed','returned','remaining','recognized','version'])||jsonb_build_object('version',gf_fin.num(l.body,'commitmentVersion')) END,
    'agreement',to_jsonb(a)-'spent','need',to_jsonb(ne)-'paid',
    'category',to_jsonb(ct)-'spent','relation',to_jsonb(nl)-'spent') ORDER BY l.ord),
    array_agg(DISTINCT a.agreement_id::text ORDER BY a.agreement_id::text)
 INTO terms,touched
 FROM jsonb_array_elements(p->'lines') WITH ORDINALITY l(body,ord)
 JOIN gf_fin.commitment c ON c.workspace_id=w AND c.project_id=j AND c.commitment_id=gf_fin.ident_field(l.body,'commitmentId')
 JOIN gf_fin.agreement a ON a.workspace_id=w AND a.project_id=j AND a.agreement_id=c.agreement_id
 JOIN gf_fin.need ne ON ne.workspace_id=w AND ne.project_id=j AND ne.need_id=gf_fin.ident_field(l.body,'needId')
 JOIN gf_fin.category_limit ct ON ct.workspace_id=w AND ct.project_id=j AND ct.agreement_id=a.agreement_id AND ct.category_id=ne.category_id
 JOIN gf_fin.need_limit nl ON nl.workspace_id=w AND nl.project_id=j AND nl.agreement_id=a.agreement_id AND nl.need_id=ne.need_id
 WHERE versions IS NULL OR c.version=(versions->>c.commitment_id)::numeric;
 IF terms IS NULL OR jsonb_array_length(terms)<>n THEN RAISE EXCEPTION 'settlement_binding_terms'; END IF;
 -- Todas las reglas de acuerdos tocados, como en Reference. Las versiones de
 -- acuerdo vinculan también modificaciones del resto de sus ámbitos.
 SELECT coalesce(jsonb_agg(jsonb_build_object('rule',r.body,'amount',r.amount,'base',to_jsonb(b)) ORDER BY r.rule_id),'[]'::jsonb) INTO rules
 FROM gf_fin.financial_rule r JOIN gf_fin.rule_base b ON b.workspace_id=w AND b.project_id=j AND b.base_id=gf_fin.ident_field(r.body,'baseId') AND b.version=gf_fin.num(r.body,'baseVersion')
 WHERE r.workspace_id=w AND r.project_id=j AND r.agreement_id=ANY(touched);
 SELECT z.body INTO rate FROM gf_fin.rate_current z WHERE z.workspace_id=w AND z.project_id=j;
 IF rate IS NULL THEN RAISE EXCEPTION 'settlement_binding_rate'; END IF;
 RETURN sha256(convert_to(jsonb_build_object('domain','grantflow/postgres/settlement-binding/v1','workspace',w,'project',j,'profile',pr.profile,'currency',pr.currency_id,'unit',pr.budget_unit_id,'asset',pr.asset_id,'Q',pr.quantum,'phase',pr.phase,'validFrom',pr.valid_from,'validUntil',pr.valid_until,'rate',rate,'terms',terms,'rules',rules)::text,'UTF8'));
END $$;
CREATE OR REPLACE FUNCTION gf_fin.settle_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE t numeric:=gf_fin.num(p,'at');u gf_fin.u64:=gf_fin.num(p,'validUntil');rt gf_fin.rate_current%ROWTYPE;c gf_fin.commitment%ROWTYPE;a gf_fin.agreement%ROWTYPE;n gf_fin.need%ROWTYPE;ct gf_fin.category_limit%ROWTYPE;nl gf_fin.need_limit%ROWTYPE;l jsonb;amt gf_fin.u64;b gf_fin.u256;rows jsonb:='[]';actors text[];ev jsonb;g record;cnt integer;versions jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','validUntil','atomicity','orderId','rateVersion','rateEvidenceId','lines']);
 IF gf_fin.str(p,'atomicity')<>'Atomic' OR pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<u AND u<=pr.valid_until) THEN RAISE EXCEPTION 'settlement_window';END IF;
 PERFORM gf_fin.ident_field(p,'orderId');
 SELECT * INTO rt FROM gf_fin.rate_current z WHERE z.workspace_id=w AND z.project_id=j;
 IF NOT FOUND OR NOT gf_fin.window_ok(rt.body,t,u) OR gf_fin.num(p,'rateVersion')<>gf_fin.num(rt.body,'version') OR gf_fin.ident_field(p,'rateEvidenceId')<>gf_fin.ident_field(rt.body,'evidenceId') THEN RAISE EXCEPTION 'rate_binding';END IF;
 cnt:=jsonb_array_length(gf_fin.arr(p,'lines',16));IF cnt=0 OR pr.order_count>=4096 OR pr.line_count+cnt>65536 THEN RAISE EXCEPTION 'order_cardinality';END IF;
 IF EXISTS(SELECT 1 FROM gf_fin.transition z WHERE z.workspace_id=w AND z.project_id=j AND z.order_id=gf_fin.ident_field(p,'orderId')) THEN RAISE EXCEPTION 'order_replay';END IF;
 IF pr.profile='dual-adaptive/v2' AND p->>'orderId' LIKE 'part-v2:%' THEN versions:=gf_fin.partition_commitment_versions(w,j,p);END IF;
 FOR l IN SELECT value FROM jsonb_array_elements(p->'lines') LOOP
  PERFORM gf_fin.fields(l,ARRAY['commitmentId','needId','recipientId','amount','recognizedQuanta','commitmentVersion','agreementVersion','agreementEvidenceId','valuationVersion','valuationEvidenceId','authorizationVersion','authorizationEvidenceId']);amt:=gf_fin.num(l,'amount');b:=gf_fin.num(l,'recognizedQuanta');
  SELECT * INTO c FROM gf_fin.commitment z WHERE z.workspace_id=w AND z.project_id=j AND z.commitment_id=gf_fin.ident_field(l,'commitmentId');
  IF NOT FOUND OR c.status<>'Live' OR NOT(c.valid_from<=t AND u<=c.valid_until) OR c.version IS DISTINCT FROM (CASE WHEN versions IS NULL THEN gf_fin.num(l,'commitmentVersion') ELSE (versions->>c.commitment_id)::numeric END) OR amt=0 OR b<>amt*rt.factor THEN RAISE EXCEPTION 'commitment_or_conversion';END IF;
  SELECT * INTO a FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=c.agreement_id;
  IF NOT FOUND OR NOT(a.valid_from<=t AND u<=a.valid_until) OR a.version<>gf_fin.num(l,'agreementVersion') OR a.evidence_id<>gf_fin.ident_field(l,'agreementEvidenceId') THEN RAISE EXCEPTION 'agreement_binding';END IF;
  SELECT * INTO n FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=gf_fin.ident_field(l,'needId');
  IF NOT FOUND OR n.recipient_id<>gf_fin.ident_field(l,'recipientId') OR NOT gf_fin.window_ok(n.valuation,t,u) OR NOT gf_fin.window_ok(n.authorization_body,t,u) OR n.authorization_body->'valuationVersion' IS DISTINCT FROM n.valuation->'version' OR n.authorization_body->'valuationEvidenceId' IS DISTINCT FROM n.valuation->'evidenceId' OR gf_fin.num(l,'valuationVersion')<>gf_fin.num(n.valuation,'version') OR gf_fin.ident_field(l,'valuationEvidenceId')<>gf_fin.ident_field(n.valuation,'evidenceId') OR gf_fin.num(l,'authorizationVersion')<>gf_fin.num(n.authorization_body,'version') OR gf_fin.ident_field(l,'authorizationEvidenceId')<>gf_fin.ident_field(n.authorization_body,'evidenceId') THEN RAISE EXCEPTION 'need_binding';END IF;
  SELECT * INTO nl FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a.agreement_id AND z.need_id=n.need_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ineligible';END IF;
  SELECT * INTO ct FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a.agreement_id AND z.category_id=n.category_id;
  -- Sólo los ámbitos tocados, máximo 16 líneas. Se conservan datos históricos de la transición.
  rows:=rows||jsonb_build_array(l||jsonb_build_object('agreementId',a.agreement_id,'categoryId',n.category_id,'funderId',a.funder_id,'authorizationAuthorityId',n.authorization_authority,'beneficiaryId',n.beneficiary_id,'commitmentBefore',(CASE WHEN versions IS NOT NULL AND c.version<>gf_fin.num(l,'commitmentVersion') THEN jsonb_build_object('version',c.version::text) ELSE '{}'::jsonb END)||jsonb_build_object('remaining',c.remaining::text,'recognized',c.recognized::text,'validFrom',c.valid_from::text,'validUntil',c.valid_until::text),'agreementBefore',jsonb_build_object('limit',a.total_limit::text,'spent',a.spent::text,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text),'valuation',n.valuation,'authorization',n.authorization_body,'needPaidBefore',n.paid::text,'categoryBefore',jsonb_build_object('limit',ct.maximum::text,'spent',ct.spent::text),'relationBefore',jsonb_build_object('limit',nl.maximum::text,'spent',nl.spent::text)));
 END LOOP;
 IF (SELECT count(DISTINCT (x->>'commitmentId',x->>'needId')) FROM jsonb_array_elements(rows) z(x))<>cnt THEN RAISE EXCEPTION 'duplicate_pair';END IF;
 FOR g IN SELECT x->>'commitmentId' AS i,sum((x->>'amount')::numeric) AS q,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1 LOOP
  SELECT * INTO c FROM gf_fin.commitment z WHERE z.workspace_id=w AND z.project_id=j AND z.commitment_id=g.i;
  IF g.q>c.remaining THEN RAISE EXCEPTION 'balance';END IF;
 END LOOP;
 FOR g IN SELECT x->>'needId' AS i,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1 LOOP
  SELECT * INTO n FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=g.i;
  IF g.b>greatest(0,least(gf_fin.num(n.valuation,'amount'),gf_fin.num(n.authorization_body,'limit'))-n.paid) OR (n.coverage='FULL_REQUIRED' AND g.b<>greatest(0,gf_fin.num(n.valuation,'amount')-n.paid)) THEN RAISE EXCEPTION 'need_aggregate_or_full';END IF;
 END LOOP;
 FOR g IN SELECT x->>'agreementId' AS i,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1 LOOP
  SELECT * INTO a FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=g.i;
  IF g.b>greatest(0,gf_fin.maximum(w,j,a.agreement_id,'Agreement',a.agreement_id,a.total_limit,t,u)-a.spent) THEN RAISE EXCEPTION 'agreement_aggregate';END IF;
 END LOOP;
 FOR g IN SELECT x->>'agreementId' AS i,x->>'categoryId' AS s,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1,2 LOOP
  SELECT * INTO ct FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=g.i AND z.category_id=g.s;
  IF g.b>greatest(0,gf_fin.maximum(w,j,ct.agreement_id,'Category',ct.category_id,ct.maximum,t,u)-ct.spent) THEN RAISE EXCEPTION 'category_aggregate';END IF;
 END LOOP;
 FOR g IN SELECT x->>'agreementId' AS i,x->>'needId' AS s,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1,2 LOOP
  SELECT * INTO nl FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=g.i AND z.need_id=g.s;
  IF g.b>greatest(0,gf_fin.maximum(w,j,nl.agreement_id,'Need',nl.need_id,nl.maximum,t,u)-nl.spent) THEN RAISE EXCEPTION 'relation_aggregate';END IF;
 END LOOP;
 SELECT array_agg(DISTINCT actor ORDER BY actor) INTO actors FROM jsonb_array_elements(rows) z(x) CROSS JOIN LATERAL unnest(ARRAY[x->>'funderId',x->>'authorizationAuthorityId']) k(actor);
 ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,u,pr.head+1);
 UPDATE gf_fin.commitment z SET remaining=z.remaining-agg.q,disbursed=z.disbursed+agg.q,recognized=z.recognized+agg.b,version=z.version+1 FROM (SELECT x->>'commitmentId' AS i,sum((x->>'amount')::numeric) AS q,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1) agg WHERE z.workspace_id=w AND z.project_id=j AND z.commitment_id=agg.i;
 UPDATE gf_fin.need z SET paid=z.paid+agg.b FROM (SELECT x->>'needId' AS i,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1) agg WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=agg.i;
 UPDATE gf_fin.agreement z SET spent=z.spent+agg.b FROM (SELECT x->>'agreementId' AS i,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1) agg WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=agg.i;
 UPDATE gf_fin.category_limit z SET spent=z.spent+agg.b FROM (SELECT x->>'agreementId' AS i,x->>'categoryId' AS s,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1,2) agg WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=agg.i AND z.category_id=agg.s;
 UPDATE gf_fin.need_limit z SET spent=z.spent+agg.b FROM (SELECT x->>'agreementId' AS i,x->>'needId' AS s,sum((x->>'recognizedQuanta')::numeric) AS b FROM jsonb_array_elements(rows) z(x) GROUP BY 1,2) agg WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=agg.i AND z.need_id=agg.s;
 UPDATE gf_fin.project z SET order_count=pr.order_count+1,line_count=pr.line_count+cnt WHERE z.workspace_id=w AND z.project_id=j;
 RETURN jsonb_build_object('lines',rows,'rate',rt.body,'k',rt.factor::text,'Q',pr.quantum::text,'consents',ev,'ruleVersions',coalesce((SELECT jsonb_agg(jsonb_build_object('ruleId',r.rule_id,'version',r.body->>'version','evidenceId',r.body->>'evidenceId') ORDER BY r.rule_id) FROM gf_fin.financial_rule r WHERE r.workspace_id=w AND r.project_id=j AND r.effect='AuthorizationMaximum' AND r.agreement_id IN (SELECT DISTINCT x->>'agreementId' FROM jsonb_array_elements(rows) z(x))),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION gf_fin.partition_commitment_versions(gf_fin.ident,gf_fin.ident,jsonb) FROM PUBLIC,gf_fin_consenter,gf_fin_writer,gf_fin_reader,gf_fin_runtime_reader,gf_fin_runtime_writer,gf_fin_config,gf_fin_attestor;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
COMMIT;
