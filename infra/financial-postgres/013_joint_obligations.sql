-- CORE-12A: grupos indivisibles de cobertura residual, fijos al constituir.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE TABLE gf_fin.joint_member (
 workspace_id gf_fin.ident NOT NULL,project_id gf_fin.ident NOT NULL,
 need_id gf_fin.ident NOT NULL,group_id gf_fin.ident NOT NULL,
 PRIMARY KEY(workspace_id,project_id,need_id),
 FOREIGN KEY(workspace_id,project_id,need_id) REFERENCES gf_fin.need);
CREATE INDEX joint_member_group ON gf_fin.joint_member(workspace_id,project_id,group_id,need_id);
REVOKE ALL ON gf_fin.joint_member FROM PUBLIC;
CREATE FUNCTION gf_fin.install_joint_groups(w gf_fin.ident,j gf_fin.ident,gs jsonb) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE g jsonb;gid gf_fin.ident;prior text;members text[];
BEGIN
 FOR g IN SELECT value FROM jsonb_array_elements(gs) LOOP
  PERFORM gf_fin.fields(g,ARRAY['groupId','needIds']);gid:=gf_fin.ident_field(g,'groupId');
  IF prior IS NOT NULL AND prior COLLATE "C">=gid::text COLLATE "C" THEN RAISE EXCEPTION 'joint_group_order';END IF;prior:=gid::text;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(gf_fin.arr(g,'needIds',512)) z(v) WHERE jsonb_typeof(v)<>'string') THEN RAISE EXCEPTION 'joint_need_identity';END IF;
  SELECT array_agg((v::gf_fin.ident)::text ORDER BY ord) INTO members FROM jsonb_array_elements_text(g->'needIds') WITH ORDINALITY z(v,ord);
  IF members IS NULL OR cardinality(members)<2 OR members IS DISTINCT FROM ARRAY(SELECT DISTINCT v COLLATE "C" FROM unnest(members) v ORDER BY 1) THEN RAISE EXCEPTION 'joint_need_order';END IF;
  IF EXISTS(SELECT unnest(members) EXCEPT SELECT n.need_id::text FROM gf_fin.need n WHERE n.workspace_id=w AND n.project_id=j AND n.coverage='FULL_REQUIRED') THEN RAISE EXCEPTION 'joint_need_scope_or_coverage';END IF;
  IF EXISTS(SELECT 1 FROM gf_fin.joint_member z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id::text=ANY(members)) THEN RAISE EXCEPTION 'joint_overlap';END IF;
  INSERT INTO gf_fin.joint_member SELECT w,j,v::gf_fin.ident,gid FROM unnest(members) v;
 END LOOP;
END $$;
CREATE FUNCTION gf_fin.joint_groups(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('groupId',g,'needIds',ns) ORDER BY g COLLATE "C"),'[]'::jsonb)
 FROM (SELECT group_id::text AS g,jsonb_agg(need_id::text ORDER BY need_id::text COLLATE "C") AS ns FROM gf_fin.joint_member WHERE workspace_id=w AND project_id=j GROUP BY group_id) z
$$;
-- Sólo grupos tocados: agregación de líneas, índice por necesidad, índice por grupo.
CREATE FUNCTION gf_fin.check_joint_settlement(w gf_fin.ident,j gf_fin.ident,ls jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb; incomplete boolean;
BEGIN
 WITH credits AS (SELECT gf_fin.ident_field(x,'needId') AS nid,sum(gf_fin.num(x,'recognizedQuanta')) AS b FROM jsonb_array_elements(ls) z(x) GROUP BY 1),
 touched AS (SELECT DISTINCT m.group_id FROM credits c JOIN gf_fin.joint_member m ON m.workspace_id=w AND m.project_id=j AND m.need_id=c.nid),
 grouped AS (
  SELECT m.group_id,jsonb_agg(m.need_id::text ORDER BY m.need_id::text COLLATE "C") AS members,
   jsonb_agg(to_jsonb(n)-'paid' ORDER BY m.need_id::text COLLATE "C") AS terms,
   bool_or(coalesce(c.b,0)<>greatest(0,gf_fin.num(n.valuation,'amount')-n.paid)) AS incomplete_group
  FROM touched t JOIN gf_fin.joint_member m ON m.workspace_id=w AND m.project_id=j AND m.group_id=t.group_id
  JOIN gf_fin.need n ON n.workspace_id=w AND n.project_id=j AND n.need_id=m.need_id
  LEFT JOIN credits c ON c.nid=n.need_id GROUP BY m.group_id
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('groupId',group_id,'needIds',members,'terms',terms) ORDER BY group_id::text COLLATE "C"),'[]'::jsonb),coalesce(bool_or(incomplete_group),false)
 INTO result,incomplete FROM grouped;
 IF incomplete THEN RAISE EXCEPTION 'joint_obligation_incomplete';END IF;
 RETURN result;
END $$;
-- Estructura inmutable: un grupo no puede aparecer en dos hijos del mismo plan.
CREATE FUNCTION gf_fin.check_joint_partition(w gf_fin.ident,j gf_fin.ident,ls jsonb) RETURNS void
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(ls) z(x) JOIN gf_fin.joint_member m ON m.workspace_id=w AND m.project_id=j AND m.need_id=gf_fin.ident_field(x->'line','needId') GROUP BY m.group_id HAVING count(DISTINCT x->>'partition')>1) THEN RAISE EXCEPTION 'joint_partition_split';END IF;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.configure_terms(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; pr gf_fin.project%ROWTYPE; x jsonb; v jsonb; au jsonb; ag gf_fin.agreement%ROWTYPE; a gf_fin.ident; t numeric; n integer; policy jsonb; initial_agreements jsonb; accepted gf_fin.u64; parties text[]; pol gf_fin.ident; vf gf_fin.u64; vu gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','openerId','rate','agreements','needs','categories','relations','bases','rules','revisionPolicies','closingActors'] || CASE WHEN p ? 'jointObligations' THEN ARRAY['jointObligations'] ELSE ARRAY[]::text[] END);
 IF octet_length(p::text)>8388608 THEN RAISE EXCEPTION 'configuration_bytes';END IF;
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');PERFORM gf_fin.require_grant(w,'Configure',gf_fin.ident_field(p,'openerId'));
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR pr.terms_ready OR pr.head<>0 OR pr.attestation_count<>0 OR pr.phase<>'Open' THEN RAISE EXCEPTION 'configuration_state'; END IF;PERFORM gf_fin.check_clock_mode(pr.clock_mode);t:=pr.last_at;
 IF NOT gf_fin.window_ok(p->'rate',t,t+1) OR gf_fin.num(p->'rate','version')<>1 OR gf_fin.num(p->'rate','validUntil')>pr.valid_until THEN RAISE EXCEPTION 'rate_initial'; END IF;
 INSERT INTO gf_fin.rate_current VALUES(w,j,p->'rate',gf_fin.factor(p->'rate',pr.quantum));PERFORM gf_fin.mark_evidence(w,j,gf_fin.ident_field(p->'rate','evidenceId'));
 -- El acuerdo de 10A se conserva; los adicionales quedan fijados al configurar.
 FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(p,'agreements',511)) LOOP
  PERFORM gf_fin.fields(x,ARRAY['agreementId','funderId','evidenceId','validFrom','validUntil','totalLimit']);IF NOT gf_fin.window_ok(x,t,t+1) THEN RAISE EXCEPTION 'agreement_window';END IF;
  INSERT INTO gf_fin.agreement(workspace_id,project_id,agreement_id,funder_id,version,evidence_id,valid_from,valid_until,total_limit) VALUES(w,j,gf_fin.ident_field(x,'agreementId'),gf_fin.ident_field(x,'funderId'),1,gf_fin.ident_field(x,'evidenceId'),gf_fin.num(x,'validFrom'),gf_fin.num(x,'validUntil'),gf_fin.num(x,'totalLimit'));
 END LOOP;
 INSERT INTO gf_fin.version_evidence SELECT w,j,z.evidence_id FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j;
 FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(p,'needs',512)) LOOP
  PERFORM gf_fin.fields(x,ARRAY['needId','categoryId','beneficiaryId','recipientId','valuationAuthorityId','authorizationAuthorityId','coverage','valuation','authorization']);v:=x->'valuation';au:=x->'authorization';PERFORM gf_fin.check_valuation(v);PERFORM gf_fin.check_authorization(au,v);
  IF gf_fin.num(v,'version')<>1 OR gf_fin.num(au,'version')<>1 OR gf_fin.num(v,'amount')=0 OR NOT gf_fin.window_ok(v,t,t+1) OR NOT gf_fin.window_ok(au,t,t+1) THEN RAISE EXCEPTION 'need_initial';END IF;
  INSERT INTO gf_fin.need VALUES(w,j,gf_fin.ident_field(x,'needId'),gf_fin.ident_field(x,'categoryId'),gf_fin.ident_field(x,'beneficiaryId'),gf_fin.ident_field(x,'recipientId'),gf_fin.ident_field(x,'valuationAuthorityId'),gf_fin.ident_field(x,'authorizationAuthorityId'),gf_fin.str(x,'coverage'),v,au,0);
  PERFORM gf_fin.mark_evidence(w,j,gf_fin.ident_field(v,'evidenceId'));PERFORM gf_fin.mark_evidence(w,j,gf_fin.ident_field(au,'evidenceId'));
 END LOOP;
 IF p ? 'jointObligations' THEN
  IF pr.profile<>'dual-adaptive/v2' THEN RAISE EXCEPTION 'joint_profile';END IF;
  PERFORM gf_fin.install_joint_groups(w,j,gf_fin.arr(p,'jointObligations',256));
 END IF;
 FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(p,'categories',8192)) LOOP
  PERFORM gf_fin.fields(x,ARRAY['agreementId','categoryId','limit']);INSERT INTO gf_fin.category_limit VALUES(w,j,gf_fin.ident_field(x,'agreementId'),gf_fin.ident_field(x,'categoryId'),gf_fin.num(x,'limit'),0);
 END LOOP;
 IF EXISTS(SELECT 1 FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND NOT EXISTS(SELECT 1 FROM gf_fin.category_limit c WHERE c.workspace_id=w AND c.project_id=j AND c.agreement_id=z.agreement_id)) THEN RAISE EXCEPTION 'agreement_categories';END IF;
 FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(p,'relations',8192)) LOOP
  PERFORM gf_fin.fields(x,ARRAY['agreementId','needId','categoryId','limit']);INSERT INTO gf_fin.need_limit VALUES(w,j,gf_fin.ident_field(x,'agreementId'),gf_fin.ident_field(x,'needId'),gf_fin.ident_field(x,'categoryId'),gf_fin.num(x,'limit'),0);
 END LOOP;
 FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(p,'bases',512)) LOOP
  PERFORM gf_fin.fields(x,ARRAY['baseId','version','amount']);INSERT INTO gf_fin.rule_base VALUES(w,j,gf_fin.ident_field(x,'baseId'),gf_fin.num(x,'version'),gf_fin.num(x,'amount'));
 END LOOP;
 FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(p,'rules',512)) LOOP IF gf_fin.num(x,'version')<>1 THEN RAISE EXCEPTION 'rule_initial_version';END IF;PERFORM gf_fin.install_rule(w,j,x);END LOOP;
 IF (SELECT coalesce(sum(jsonb_array_length(gf_fin.arr(z.value,'grants',512))),0) FROM jsonb_array_elements(gf_fin.arr(p,'revisionPolicies',512)) z)>512 THEN RAISE EXCEPTION 'grant_cardinality';END IF;
 FOR policy IN SELECT value FROM jsonb_array_elements(p->'revisionPolicies') LOOP
  IF pr.profile='dual-adaptive/v2' AND policy ? 'requiredParties' THEN
   PERFORM gf_fin.fields(policy,ARRAY['agreementId','policyId','version','validFrom','validUntil','requiredParties','grants']);
   a:=gf_fin.ident_field(policy,'agreementId');pol:=gf_fin.ident_field(policy,'policyId');vf:=gf_fin.num(policy,'validFrom');vu:=gf_fin.num(policy,'validUntil');
   IF gf_fin.num(policy,'version')<>1 OR NOT(vf<=t AND t<vu) THEN RAISE EXCEPTION 'policy_initial';END IF;
   SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
   IF NOT FOUND THEN RAISE EXCEPTION 'policy_agreement';END IF;
   IF EXISTS(SELECT 1 FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND z.body->>'policyId'=pol) THEN RAISE EXCEPTION 'policy_identity';END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(gf_fin.arr(policy,'requiredParties',512)) k(z) WHERE jsonb_typeof(z)<>'string') THEN RAISE EXCEPTION 'party_change';END IF;
   SELECT array_agg((z::gf_fin.ident)::text ORDER BY z COLLATE "C") INTO parties FROM jsonb_array_elements_text(policy->'requiredParties') k(z);
   IF parties IS NULL OR NOT(ag.funder_id::text=ANY(parties)) OR cardinality(parties)<> (SELECT count(DISTINCT z) FROM unnest(parties) k(z)) THEN RAISE EXCEPTION 'funder_party';END IF;
   INSERT INTO gf_fin.revision_policy VALUES(w,j,a,policy);
   FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(policy,'grants',512)) LOOP
    PERFORM gf_fin.fields(x,ARRAY['partyId','actorId','grantId','action','validFrom','validUntil']);
    IF NOT(gf_fin.ident_field(x,'partyId')::text=ANY(parties)) OR gf_fin.str(x,'action') NOT IN ('ReviseAgreementLimits','ReviseAgreementEligibility','ReviseAgreementEligibilityStatus') OR NOT(vf<=gf_fin.num(x,'validFrom') AND gf_fin.num(x,'validFrom')<gf_fin.num(x,'validUntil') AND gf_fin.num(x,'validUntil')<=vu) THEN RAISE EXCEPTION 'grant_change';END IF;
    INSERT INTO gf_fin.revision_grant(workspace_id,project_id,agreement_id,party_id,actor_id,grant_id,valid_from,valid_until,action) VALUES(w,j,a,gf_fin.ident_field(x,'partyId'),gf_fin.ident_field(x,'actorId'),gf_fin.ident_field(x,'grantId'),gf_fin.num(x,'validFrom'),gf_fin.num(x,'validUntil'),gf_fin.str(x,'action'));
   END LOOP;
  ELSE
  PERFORM gf_fin.fields(policy,ARRAY['agreementId','policyId','version','validFrom','validUntil','grants']);a:=gf_fin.ident_field(policy,'agreementId');PERFORM gf_fin.ident_field(policy,'policyId');
  IF pr.profile='dual-adaptive/v2' THEN PERFORM gf_fin.num(policy,'validFrom')::gf_fin.u64,gf_fin.num(policy,'validUntil')::gf_fin.u64;END IF;
  IF pr.profile='dual-adaptive/v2' AND EXISTS(SELECT 1 FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND z.body->>'policyId'=policy->>'policyId') THEN RAISE EXCEPTION 'policy_identity';END IF;
  IF gf_fin.num(policy,'version')<>1 OR NOT gf_fin.window_ok(policy,t,t+1) THEN RAISE EXCEPTION 'policy_initial';END IF;
  INSERT INTO gf_fin.revision_policy VALUES(w,j,a,policy);
  FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(policy,'grants',512)) LOOP
   PERFORM gf_fin.fields(x,ARRAY['partyId','actorId','grantId','action','validFrom','validUntil']);
   IF gf_fin.str(x,'action')<>'ReviseAgreementLimits' OR NOT(gf_fin.num(policy,'validFrom')<=gf_fin.num(x,'validFrom') AND gf_fin.num(x,'validFrom')<gf_fin.num(x,'validUntil') AND gf_fin.num(x,'validUntil')<=gf_fin.num(policy,'validUntil')) THEN RAISE EXCEPTION 'grant_window';END IF;
   INSERT INTO gf_fin.revision_grant VALUES(w,j,a,gf_fin.ident_field(x,'partyId'),gf_fin.ident_field(x,'actorId'),gf_fin.ident_field(x,'grantId'),gf_fin.num(x,'validFrom'),gf_fin.num(x,'validUntil'));
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM gf_fin.revision_grant g JOIN gf_fin.agreement z USING(workspace_id,project_id,agreement_id) WHERE g.workspace_id=w AND g.project_id=j AND g.agreement_id=a AND g.party_id=z.funder_id) THEN RAISE EXCEPTION 'funder_party';END IF;
  END IF;
 END LOOP;
 FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(p,'closingActors',512)) LOOP
  IF jsonb_typeof(x)<>'string' THEN RAISE EXCEPTION 'closing_actor';END IF;INSERT INTO gf_fin.closing_authority VALUES(w,j,(x#>>'{}')::gf_fin.ident);
 END LOOP;
 IF gf_fin.is_runtime() THEN
  accepted:=gf_fin.now_ms();
  IF NOT(pr.valid_from<=accepted AND accepted<pr.valid_until) OR NOT gf_fin.window_ok(p->'rate',accepted,accepted+1) OR EXISTS(SELECT 1 FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND NOT(z.valid_from<=accepted AND accepted<z.valid_until)) OR EXISTS(SELECT 1 FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND (NOT gf_fin.window_ok(z.valuation,accepted,accepted+1) OR NOT gf_fin.window_ok(z.authorization_body,accepted,accepted+1))) OR EXISTS(SELECT 1 FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND NOT gf_fin.window_ok(z.body,accepted,accepted+1)) THEN RAISE EXCEPTION 'server_configuration_window';END IF;
 END IF;
 SELECT jsonb_agg(jsonb_build_object('agreementId',z.agreement_id,'funderId',z.funder_id,'version',z.version::text,'evidenceId',z.evidence_id,'validFrom',z.valid_from::text,'validUntil',z.valid_until::text,'totalLimit',z.total_limit::text) ORDER BY z.agreement_id) INTO initial_agreements FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j;
 INSERT INTO gf_fin.genesis_terms VALUES(w,j,p||jsonb_build_object('agreements',initial_agreements,'project',jsonb_build_object('profile',pr.profile,'currencyId',pr.currency_id,'unitId',pr.budget_unit_id,'assetId',pr.asset_id,'Q',pr.quantum::text,'validFrom',pr.valid_from::text,'validUntil',pr.valid_until::text,'at',pr.last_at::text)));
 IF accepted IS NOT NULL THEN UPDATE gf_fin.genesis_terms z SET body=z.body||jsonb_build_object('clockMode','Server','configuredAt',accepted::text,'openedAt',floor(extract(epoch FROM pr.opened_at)*1000)::text) WHERE z.workspace_id=w AND z.project_id=j;END IF;
 UPDATE gf_fin.project z SET terms_ready=true WHERE z.workspace_id=w AND z.project_id=j;
 RETURN jsonb_build_object('status','Configured','head','0','externalTransfer',false);
END $$;
CREATE OR REPLACE FUNCTION gf_fin.settlement_binding(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project) RETURNS bytea LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE terms jsonb; rules jsonb; rate jsonb; n integer; touched text[]; versions jsonb; joint jsonb;
BEGIN
 IF pr.profile<>'dual-adaptive/v2' OR pr.workspace_id<>w OR pr.project_id<>j OR p->>'operation'<>'Settle' THEN RAISE EXCEPTION 'settlement_binding_scope'; END IF;
 n:=jsonb_array_length(gf_fin.arr(p,'lines',16));
 IF n=0 THEN RAISE EXCEPTION 'settlement_binding_lines'; END IF;
 joint:=gf_fin.check_joint_settlement(w,j,p->'lines');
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
 RETURN sha256(convert_to((jsonb_build_object('domain','grantflow/postgres/settlement-binding/v1','workspace',w,'project',j,'profile',pr.profile,'currency',pr.currency_id,'unit',pr.budget_unit_id,'asset',pr.asset_id,'Q',pr.quantum,'phase',pr.phase,'validFrom',pr.valid_from,'validUntil',pr.valid_until,'rate',rate,'terms',terms,'rules',rules)||CASE WHEN joint='[]'::jsonb THEN '{}'::jsonb ELSE jsonb_build_object('jointObligations',joint) END)::text,'UTF8'));
END $$;
CREATE OR REPLACE FUNCTION gf_fin.partition_selection(p jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE m jsonb;d jsonb;i integer;v numeric;w gf_fin.ident;j gf_fin.ident;pr gf_fin.project%ROWTYPE;oid gf_fin.ident;ls jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['manifest','index','expectedHead','executorId']);m:=p->'manifest';d:=gf_fin.partition_descriptor(m);
 v:=gf_fin.num(p,'index');IF v>255 OR v>=(d->>'childCount')::integer THEN RAISE EXCEPTION 'partition_index';END IF;i:=v::integer;
 PERFORM gf_fin.num(p,'expectedHead')::gf_fin.u64;PERFORM gf_fin.ident_field(p,'executorId');
 w:=gf_fin.ident_field(m,'scopeId');j:=gf_fin.ident_field(m,'projectId');SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j;
 IF NOT FOUND OR pr.profile<>m->>'profile' OR pr.budget_unit_id<>m->>'unitId' OR pr.asset_id<>m->>'assetId' THEN RAISE EXCEPTION 'partition_scope';END IF;
 PERFORM gf_fin.check_joint_partition(w,j,m->'lines');
 oid:=((d->>'planId')||':'||i::text)::gf_fin.ident;
 SELECT jsonb_agg(z.v->'line' ORDER BY z.n) INTO ls FROM jsonb_array_elements(m->'lines') WITH ORDINALITY z(v,n) WHERE z.v->>'partition'=i::text;
 RETURN d||jsonb_build_object('command',jsonb_build_object('workspaceId',w,'projectId',j,'requestId',oid,'executorId',p->>'executorId','expectedHead',p->>'expectedHead','operation','Settle','at',m->>'at','validUntil',m->>'validUntil','atomicity','Atomic','orderId',oid,'rateVersion',m->>'rateVersion','rateEvidenceId',m->>'rateEvidenceId','lines',ls));
END $$;
CREATE OR REPLACE FUNCTION gf_fin.read_planning(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb; joint jsonb;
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
  IF result IS NOT NULL THEN joint:=gf_fin.joint_groups(w,j);IF joint<>'[]'::jsonb THEN result:=result||jsonb_build_object('jointObligations',joint);END IF;END IF;
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION gf_fin.read_terms(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb; joint jsonb;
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
 FROM gf_fin.project p WHERE p.workspace_id=w AND p.project_id=j; IF result IS NOT NULL THEN joint:=gf_fin.joint_groups(w,j);IF joint<>'[]'::jsonb THEN result:=result||jsonb_build_object('jointObligations',joint);END IF;END IF;
 RETURN result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
COMMIT;
