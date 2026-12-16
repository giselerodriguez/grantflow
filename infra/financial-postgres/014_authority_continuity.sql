-- CORE-12A: representación económica acotada por objeto/facultad; sin transferencia de titularidad.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE TABLE gf_fin.authority_mandate (
 workspace_id gf_fin.ident NOT NULL,project_id gf_fin.ident NOT NULL,
 faculty text NOT NULL CHECK(faculty IN ('ReviseRule','ReviseValuation','ReviseAuthorization','ReviseRate','AuthorizeSettlement')),
 target_id gf_fin.ident NOT NULL,holder_id gf_fin.ident NOT NULL,representative_id gf_fin.ident,
 version gf_fin.u64 NOT NULL CHECK(version>0),evidence_id gf_fin.ident NOT NULL,
 valid_from gf_fin.u64 NOT NULL,valid_until gf_fin.u64 NOT NULL,
 PRIMARY KEY(workspace_id,project_id,faculty,target_id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project,
 CHECK(valid_from<valid_until),CHECK(representative_id IS DISTINCT FROM holder_id)
);
REVOKE ALL ON gf_fin.authority_mandate FROM PUBLIC;
CREATE FUNCTION gf_fin.authority_mandate_body(a gf_fin.authority_mandate) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('targetId',a.target_id,'faculty',a.faculty,'holderId',a.holder_id,'representativeId',a.representative_id,'version',a.version::text,'evidenceId',a.evidence_id,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text)
$$;
CREATE FUNCTION gf_fin.authority_mandates(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT coalesce(jsonb_agg(gf_fin.authority_mandate_body(a) ORDER BY a.faculty COLLATE "C",a.target_id),'[]'::jsonb) FROM gf_fin.authority_mandate a WHERE a.workspace_id=w AND a.project_id=j
$$;
CREATE FUNCTION gf_fin.read_authority_mandates(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 RETURN gf_fin.authority_mandates(w,j);
END $$;
-- Sólo los mandatos correspondientes a facultades ejercidas, no todos los del proyecto.
CREATE FUNCTION gf_fin.command_authority_mandates(w gf_fin.ident,j gf_fin.ident,p jsonb,t numeric,u numeric) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE op text:=p->>'operation';rows jsonb;
BEGIN
 IF op='Settle' THEN
  SELECT coalesce(jsonb_agg(gf_fin.authority_mandate_body(a) ORDER BY a.target_id),'[]'::jsonb) INTO rows
  FROM gf_fin.authority_mandate a JOIN (SELECT DISTINCT gf_fin.ident_field(l,'needId') AS nid FROM jsonb_array_elements(gf_fin.arr(p,'lines',16)) l) z ON a.target_id=z.nid
  WHERE a.workspace_id=w AND a.project_id=j AND a.faculty='AuthorizeSettlement';
 ELSIF op IN ('ReviseRule','ReviseRate','ReviseValuation','ReviseAuthorization') THEN
  SELECT coalesce(jsonb_agg(gf_fin.authority_mandate_body(a)),'[]'::jsonb) INTO rows FROM gf_fin.authority_mandate a WHERE a.workspace_id=w AND a.project_id=j AND a.faculty=op AND a.target_id=gf_fin.ident_field(p,'targetId');
 ELSE RETURN '[]'::jsonb;END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(rows) z WHERE gf_fin.num(z,'validFrom')>t OR gf_fin.num(z,'validUntil')<u) THEN RAISE EXCEPTION 'authority_mandate_window';END IF;
 RETURN rows;
END $$;
CREATE FUNCTION gf_fin.resolve_authority_actors(w gf_fin.ident,j gf_fin.ident,p jsonb,actors text[],mandates jsonb) RETURNS text[]
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE out text[];m jsonb;
BEGIN
 IF mandates='[]'::jsonb THEN RETURN actors;END IF;
 IF p->>'operation'='Settle' THEN
  -- Reconstruir roles, no reemplazar un actor globalmente: puede ser financiador
  -- o titular directo de otra necesidad del mismo hijo.
  SELECT array_agg(DISTINCT z.actor COLLATE "C" ORDER BY z.actor COLLATE "C") INTO out FROM (
   SELECT c.funder_id::text AS actor FROM jsonb_array_elements(p->'lines') l JOIN gf_fin.commitment c ON c.workspace_id=w AND c.project_id=j AND c.commitment_id=gf_fin.ident_field(l,'commitmentId')
   UNION ALL
   SELECT coalesce(a.representative_id,n.authorization_authority)::text FROM jsonb_array_elements(p->'lines') l JOIN gf_fin.need n ON n.workspace_id=w AND n.project_id=j AND n.need_id=gf_fin.ident_field(l,'needId')
    LEFT JOIN gf_fin.authority_mandate a ON a.workspace_id=w AND a.project_id=j AND a.faculty='AuthorizeSettlement' AND a.target_id=n.need_id
  ) z;
 ELSE
  m:=mandates->0;
  IF NOT (m->>'holderId'=ANY(actors)) THEN RAISE EXCEPTION 'authority_mandate_holder';END IF;
  IF p->>'operation'='ReviseRule' AND m->>'representativeId'=ANY(actors) THEN RAISE EXCEPTION 'authority_mandate_cotitular_collision';END IF;
  SELECT array_agg(DISTINCT z.actor COLLATE "C" ORDER BY z.actor COLLATE "C") INTO out FROM (SELECT CASE WHEN x=m->>'holderId' THEN coalesce(m->>'representativeId',x) ELSE x END AS actor FROM unnest(actors) x) z;
 END IF;
 RETURN out;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.consent_class(op text) RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog,pg_temp AS $$
 SELECT CASE WHEN op='Settle' THEN 'Settlement' WHEN op IN ('ReviseAgreement','ReviseValuation','ReviseAuthorization','ReviseAgreementDirect','ReviseEligibility','ReviseEligibilityDelegated','ReviseEligibilityStatus','ReviseEligibilityStatusDelegated','ReviseRule','ReviseDelegation','RevokeDelegation','ReviseAuthorityMandate') THEN 'Revision' WHEN op='ReviseRate' THEN 'Rate' WHEN op IN ('BeginClosing','RetireCommitment','FinishClosing','RevokeAuthorityMandate') THEN 'Lifecycle' ELSE 'Unknown' END
$$;
CREATE OR REPLACE FUNCTION gf_fin.consume_consents(w gf_fin.ident,j gf_fin.ident,p jsonb,ids jsonb,actors text[],t numeric,u numeric,h bigint) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE e jsonb; c gf_fin.consent%ROWTYPE; seen text[]:='{}';out jsonb:='[]'; pr gf_fin.project%ROWTYPE; binding bytea; bound boolean:=false; n integer; family text; mandates jsonb; actor_mandates jsonb; by_actor jsonb;
BEGIN
 IF gf_fin.is_runtime() THEN
  -- Valor instalado sólo por apply_transition después del lock y del control del reloj.
  u:=greatest(u,nullif(current_setting('gf.fin_accepted_at',true),'')::numeric+1);
 END IF;
 IF jsonb_typeof(ids) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'consents';END IF;

 -- El lock del proyecto ya fue tomado por apply_transition. Una sola
 -- observación por orden, nunca una lectura de términos por firmante.
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j;
 IF NOT FOUND THEN RAISE EXCEPTION 'consent_project'; END IF;
 IF pr.profile='dual-adaptive/v2' THEN
  mandates:=gf_fin.command_authority_mandates(w,j,p,t,u);
  actors:=gf_fin.resolve_authority_actors(w,j,p,actors,mandates);
 ELSE mandates:='[]'::jsonb;END IF;
 SELECT coalesce(jsonb_object_agg(actor,ms),'{}'::jsonb) INTO by_actor FROM (SELECT coalesce(m->>'representativeId',m->>'holderId') AS actor,jsonb_agg(m ORDER BY m->>'targetId') AS ms FROM jsonb_array_elements(mandates) m GROUP BY 1) z;
 IF actors IS NULL OR jsonb_array_length(ids)<>cardinality(actors) OR cardinality(actors)>512 THEN RAISE EXCEPTION 'consents';END IF;
 n:=cardinality(actors);
 IF pr.profile='dual-adaptive/v2' THEN
  family:=gf_fin.consent_class(p->>'operation');
  IF family IS NULL OR family='Unknown' THEN RAISE EXCEPTION 'consent_operation'; END IF;
  IF family='Settlement' AND pr.settlement_consent_count+n>65536 THEN RAISE EXCEPTION 'settlement_evidence_capacity'; END IF;
  IF family='Revision' AND (pr.revision_consent_count+n>65536 OR pr.revision_count>=4096) THEN RAISE EXCEPTION 'revision_history_capacity'; END IF;
  IF family='Rate' AND pr.rate_revision_count>=4095 THEN RAISE EXCEPTION 'rate_history_capacity'; END IF;
 END IF;
 IF p->>'operation'='Settle' THEN
  IF pr.profile='dual-adaptive/v2' THEN binding:=gf_fin.settlement_binding(w,j,p,pr); END IF;
 END IF;
 FOR e IN SELECT value FROM jsonb_array_elements(ids) ORDER BY value LOOP
  IF jsonb_typeof(e)<>'string' THEN RAISE EXCEPTION 'consent_id';END IF;
  SELECT * INTO c FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=(e#>>'{}')::gf_fin.ident;
  IF NOT FOUND OR (gf_fin.is_runtime() AND floor(extract(epoch FROM c.recorded_at)*1000)>nullif(current_setting('gf.fin_accepted_at',true),'')::numeric) OR c.used_at IS NOT NULL OR c.retired_reason IS NOT NULL OR NOT(c.actor_id=ANY(actors)) OR c.actor_id=ANY(seen) OR NOT(c.valid_from<=t AND u<=c.valid_until) THEN RAISE EXCEPTION 'consent_binding';END IF;
  -- Las evidencias previas a esta migración y todas las demás operaciones
  -- mantienen la comparación exacta. Sólo expectedHead puede cambiar.
  bound:=binding IS NOT NULL AND c.settlement_binding IS NOT NULL;
  IF bound THEN
   IF (c.command-'expectedHead') IS DISTINCT FROM (p-'expectedHead') OR c.settlement_binding IS DISTINCT FROM binding THEN RAISE EXCEPTION 'consent_binding'; END IF;
  ELSIF c.command IS DISTINCT FROM p THEN RAISE EXCEPTION 'consent_binding'; END IF;
  PERFORM 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=c.login_name AND g.capability='Consent' AND g.actor_id=c.actor_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'consent_revoked';END IF;
  seen:=array_append(seen,c.actor_id::text);out:=out||jsonb_build_array(jsonb_build_object('evidenceId',c.evidence_id,'actorId',c.actor_id,'login',c.login_name,'validFrom',c.valid_from::text,'validUntil',c.valid_until::text));
  IF bound THEN
   out:=jsonb_set(out,ARRAY[(jsonb_array_length(out)-1)::text],(out->(jsonb_array_length(out)-1))||jsonb_build_object('settlementBinding',encode(binding,'hex'),'consentedHead',c.command->>'expectedHead'));
  END IF;
  actor_mandates:=by_actor->c.actor_id::text;
  IF actor_mandates IS NOT NULL THEN
   out:=jsonb_set(out,ARRAY[(jsonb_array_length(out)-1)::text],(out->(jsonb_array_length(out)-1))||jsonb_build_object('authorityMandates',actor_mandates));
  END IF;
  UPDATE gf_fin.consent z SET used_at=h WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=c.evidence_id;
 END LOOP;
 IF pr.profile='dual-adaptive/v2' AND (n>0 OR family IN ('Revision','Rate')) THEN
  -- Bajo el mismo lock; si cualquier efecto posterior falla, todo revierte.
  UPDATE gf_fin.project z SET pending_consent_count=z.pending_consent_count-n,
   settlement_consent_count=z.settlement_consent_count+CASE WHEN family='Settlement' THEN n ELSE 0 END,
   revision_consent_count=z.revision_consent_count+CASE WHEN family='Revision' THEN n ELSE 0 END,
   revision_count=z.revision_count+CASE WHEN family='Revision' THEN 1 ELSE 0 END,
   rate_revision_count=z.rate_revision_count+CASE WHEN family='Rate' THEN 1 ELSE 0 END
  WHERE z.workspace_id=w AND z.project_id=j;
 END IF;
 RETURN out;
END $$;
CREATE OR REPLACE FUNCTION gf_fin.settlement_binding(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project) RETURNS bytea LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE terms jsonb; rules jsonb; rate jsonb; n integer; touched text[]; versions jsonb; joint jsonb; mandates jsonb;
BEGIN
 IF pr.profile<>'dual-adaptive/v2' OR pr.workspace_id<>w OR pr.project_id<>j OR p->>'operation'<>'Settle' THEN RAISE EXCEPTION 'settlement_binding_scope'; END IF;
 n:=jsonb_array_length(gf_fin.arr(p,'lines',16));
 IF n=0 THEN RAISE EXCEPTION 'settlement_binding_lines'; END IF;
 joint:=gf_fin.check_joint_settlement(w,j,p->'lines');
 mandates:=gf_fin.command_authority_mandates(w,j,p,gf_fin.num(p,'at'),gf_fin.num(p,'validUntil'));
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
 RETURN sha256(convert_to((jsonb_build_object('domain','grantflow/postgres/settlement-binding/v1','workspace',w,'project',j,'profile',pr.profile,'currency',pr.currency_id,'unit',pr.budget_unit_id,'asset',pr.asset_id,'Q',pr.quantum,'phase',pr.phase,'validFrom',pr.valid_from,'validUntil',pr.valid_until,'rate',rate,'terms',terms,'rules',rules)||CASE WHEN joint='[]'::jsonb THEN '{}'::jsonb ELSE jsonb_build_object('jointObligations',joint) END||CASE WHEN mandates='[]'::jsonb THEN '{}'::jsonb ELSE jsonb_build_object('authorityMandates',mandates) END)::text,'UTF8'));
END $$;
CREATE FUNCTION gf_fin.authority_mandate_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE t numeric:=gf_fin.num(p,'at');u numeric:=gf_fin.num(p,'at')+1;x jsonb:=p->'after';op text:=p->>'operation';f text;target gf_fin.ident;holder gf_fin.ident;rep gf_fin.ident;v gf_fin.u64;eid gf_fin.ident;vf gf_fin.u64;vu gf_fin.u64;old gf_fin.authority_mandate%ROWTYPE;before jsonb;ev jsonb;after jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','targetId','after']);
 IF pr.profile<>'dual-adaptive/v2' OR pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<pr.valid_until) THEN RAISE EXCEPTION 'authority_mandate_project';END IF;
 PERFORM gf_fin.fields(x,ARRAY['faculty','holderId','representativeId','version','evidenceId','validFrom','validUntil']);f:=gf_fin.str(x,'faculty');target:=gf_fin.ident_field(p,'targetId');
 IF f='ReviseRule' THEN SELECT gf_fin.ident_field(body,'authorityId') INTO holder FROM gf_fin.financial_rule z WHERE z.workspace_id=w AND z.project_id=j AND z.rule_id=target;
 ELSIF f='ReviseRate' THEN SELECT gf_fin.ident_field(body,'authorityId') INTO holder FROM gf_fin.rate_current z WHERE z.workspace_id=w AND z.project_id=j AND gf_fin.ident_field(body,'rateId')=target;
 ELSIF f IN ('ReviseValuation','ReviseAuthorization','AuthorizeSettlement') THEN SELECT CASE WHEN f='ReviseValuation' THEN valuation_authority ELSE authorization_authority END INTO holder FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=target;
 ELSE RAISE EXCEPTION 'authority_mandate_faculty';END IF;
 IF holder IS NULL OR holder<>gf_fin.ident_field(x,'holderId') THEN RAISE EXCEPTION 'authority_mandate_holder';END IF;
 IF x->'representativeId'='null'::jsonb THEN rep:=NULL;ELSE rep:=gf_fin.ident_field(x,'representativeId');END IF;
 v:=gf_fin.num(x,'version');eid:=gf_fin.ident_field(x,'evidenceId');vf:=gf_fin.num(x,'validFrom');vu:=gf_fin.num(x,'validUntil');
 IF gf_fin.is_runtime() THEN u:=greatest(u,nullif(current_setting('gf.fin_accepted_at',true),'')::numeric+1);END IF;
 IF vf<>t OR vu<u OR vu>pr.valid_until OR rep=holder THEN RAISE EXCEPTION 'authority_mandate_window_or_identity';END IF;
 SELECT * INTO old FROM gf_fin.authority_mandate a WHERE a.workspace_id=w AND a.project_id=j AND a.faculty=f AND a.target_id=target;
 IF FOUND THEN before:=gf_fin.authority_mandate_body(old);END IF;
 IF v<>coalesce(old.version,0)+1 OR eid=old.evidence_id THEN RAISE EXCEPTION 'authority_mandate_version';END IF;
 IF (op='RevokeAuthorityMandate') IS DISTINCT FROM (rep IS NULL) OR (rep IS NULL AND (old.representative_id IS NULL OR vu<>pr.valid_until)) THEN RAISE EXCEPTION 'authority_mandate_revocation';END IF;
 PERFORM gf_fin.mark_evidence(w,j,eid);
 ev:=gf_fin.consume_consents(w,j,p,ids,ARRAY[holder::text],t,u,pr.head+1);
 INSERT INTO gf_fin.authority_mandate VALUES(w,j,f,target,holder,rep,v,eid,vf,vu)
 ON CONFLICT(workspace_id,project_id,faculty,target_id) DO UPDATE SET representative_id=EXCLUDED.representative_id,version=EXCLUDED.version,evidence_id=EXCLUDED.evidence_id,valid_from=EXCLUDED.valid_from,valid_until=EXCLUDED.valid_until;
 after:=x||jsonb_build_object('targetId',target);
 RETURN jsonb_build_object('before',before,'after',after,'consents',ev);
END $$;

CREATE OR REPLACE FUNCTION gf_fin.apply_transition_internal_008(p jsonb,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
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
 IF pr.head<>gf_fin.num(p,'expectedHead') OR t<pr.last_at OR pr.phase='Closed' OR (pr.head>=20000 AND op NOT IN ('BeginClosing','RetireCommitment','FinishClosing') AND NOT (pr.profile='dual-adaptive/v2' AND op='RevokeAuthorityMandate')) THEN RAISE EXCEPTION 'head_time_phase';END IF;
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
 ELSIF op IN ('ReviseAuthorityMandate','RevokeAuthorityMandate') THEN eff:=gf_fin.authority_mandate_effects(w,j,p,pr,ids);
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
DECLARE result jsonb; joint jsonb; mandates jsonb;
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
 IF result IS NOT NULL THEN mandates:=gf_fin.authority_mandates(w,j);IF mandates<>'[]'::jsonb THEN result:=result||jsonb_build_object('authorityMandates',mandates);END IF;END IF;
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION gf_fin.read_terms(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb; joint jsonb; mandates jsonb;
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
 IF result IS NOT NULL THEN mandates:=gf_fin.authority_mandates(w,j);IF mandates<>'[]'::jsonb THEN result:=result||jsonb_build_object('authorityMandates',mandates);END IF;END IF;
 RETURN result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.read_authority_mandates(gf_fin.ident,gf_fin.ident) TO gf_fin_reader;
COMMIT;
