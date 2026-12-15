-- GF-CORE-10C: identidad institucional y tiempo del servidor (modelo A).
-- Sólo laboratorio; el runtime SQL es un operador confiable, no un cliente público.
BEGIN;
CREATE ROLE gf_fin_runtime_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE gf_fin_runtime_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT gf_fin_reader TO gf_fin_runtime_reader;
GRANT gf_fin_config,gf_fin_attestor,gf_fin_writer,gf_fin_consenter TO gf_fin_runtime_writer;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
-- El identificador OIDC estable no cabe en el tipo PostgreSQL name (63 bytes).
ALTER TABLE gf_fin.scope_grant ALTER COLUMN login_name TYPE text COLLATE "C" USING login_name::text;
ALTER TABLE gf_fin.receipt ALTER COLUMN login_name TYPE text COLLATE "C" USING login_name::text;
ALTER TABLE gf_fin.attestation ALTER COLUMN accredited_by TYPE text COLLATE "C" USING accredited_by::text;
ALTER TABLE gf_fin.consent ALTER COLUMN login_name TYPE text COLLATE "C" USING login_name::text;
ALTER TABLE gf_fin.consent ADD COLUMN recorded_at timestamptz NOT NULL DEFAULT clock_timestamp();
ALTER TABLE gf_fin.project ADD COLUMN clock_mode text NOT NULL DEFAULT 'Logical' CHECK(clock_mode IN ('Logical','Server'));
ALTER TABLE gf_fin.project ADD COLUMN opened_at timestamptz NOT NULL DEFAULT clock_timestamp();
-- La migración no cambia el perfil ni transforma proyectos lógicos en proyectos de servidor.
CREATE FUNCTION gf_fin.is_runtime() RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT pg_has_role(session_user,'gf_fin_runtime_reader','MEMBER') OR pg_has_role(session_user,'gf_fin_runtime_writer','MEMBER')
$$;
CREATE FUNCTION gf_fin.caller(w gf_fin.ident) RETURNS text LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text:=current_setting('gf.fin_principal',true); ws text:=current_setting('gf.fin_workspace',true);
BEGIN
 IF gf_fin.is_runtime() THEN
  IF actor IS NULL OR length(actor)<>71 OR actor !~ '^iss-v1:[0-9a-f]{64}$' OR ws IS DISTINCT FROM w::text THEN RAISE EXCEPTION 'financial_context' USING ERRCODE='42501';END IF;
  RETURN actor;
 END IF;
 IF coalesce(actor,'')<>'' OR coalesce(ws,'')<>'' THEN RAISE EXCEPTION 'financial_context' USING ERRCODE='42501';END IF;
 RETURN session_user::text;
END $$;
CREATE FUNCTION gf_fin.check_clock_mode(m text) RETURNS void LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
BEGIN IF m IS DISTINCT FROM (CASE WHEN gf_fin.is_runtime() THEN 'Server' ELSE 'Logical' END) THEN RAISE EXCEPTION 'financial_clock_mode' USING ERRCODE='42501';END IF;END $$;
CREATE FUNCTION gf_fin.check_project_mode(w gf_fin.ident,j gf_fin.ident) RETURNS void LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE m text;BEGIN
 PERFORM gf_fin.caller(w);
 SELECT z.clock_mode INTO m FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j;
 IF FOUND THEN PERFORM gf_fin.check_clock_mode(m);END IF;
END $$;
CREATE FUNCTION gf_fin.now_ms() RETURNS gf_fin.u64 LANGUAGE sql VOLATILE SET search_path=pg_catalog,pg_temp AS $$
 SELECT floor(extract(epoch FROM clock_timestamp())*1000)::gf_fin.u64
$$;
-- at es tiempo económico consentido, no una prueba del reloj. Para las operaciones
-- puntuales se acepta una ventana máxima de 60s y se revisan las vigencias a now.
CREATE FUNCTION gf_fin.point_time(t numeric) RETURNS gf_fin.u64 LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog,pg_temp AS $$
DECLARE a gf_fin.u64;BEGIN
 a:=gf_fin.now_ms();IF t>a OR a>=t+60000 THEN RAISE EXCEPTION 'server_time';END IF;RETURN a;
END $$;
CREATE FUNCTION gf_fin.transition_time(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project) RETURNS gf_fin.u64 LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog,pg_temp AS $$
DECLARE a gf_fin.u64;t gf_fin.u64:=gf_fin.num(p,'at');op text:=gf_fin.str(p,'operation');x jsonb:=p->'after';n gf_fin.need%ROWTYPE;ag gf_fin.agreement%ROWTYPE;aid gf_fin.ident;
BEGIN
 IF NOT gf_fin.is_runtime() THEN RETURN NULL;END IF;
 IF op='Settle' THEN
  a:=gf_fin.now_ms();IF NOT(t<=a AND a<gf_fin.num(p,'validUntil')) THEN RAISE EXCEPTION 'server_settlement_window';END IF;
  -- settle_effects comprueba íntegro [t,validUntil), que contiene a.
  RETURN a;
 END IF;
 a:=gf_fin.point_time(t);
 IF op IN ('ReviseRate','ReviseValuation','ReviseAuthorization','ReviseAgreement','ReviseRule','ReviseDelegation') THEN
  IF NOT(pr.valid_from<=a AND a<pr.valid_until) THEN RAISE EXCEPTION 'server_project_window';END IF;
  IF op IN ('ReviseValuation','ReviseAuthorization') THEN
   SELECT * INTO n FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=gf_fin.ident_field(p,'targetId');
   IF NOT FOUND OR NOT gf_fin.window_ok(n.valuation,a,a+1) OR (op='ReviseAuthorization' AND NOT gf_fin.window_ok(n.authorization_body,a,a+1)) THEN RAISE EXCEPTION 'server_need_window';END IF;
  END IF;
  IF op IN ('ReviseAgreement','ReviseDelegation','ReviseRule') THEN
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


CREATE OR REPLACE FUNCTION gf_fin.require_grant(w gf_fin.ident, cap text, actor gf_fin.ident) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability=cap AND g.actor_id=actor FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501'; END IF;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.open_capital_project(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; a gf_fin.ident; f gf_fin.ident; t gf_fin.u64; vf gf_fin.u64; vu gf_fin.u64; af gf_fin.u64; au gf_fin.u64; accepted gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','openerId','currencyId','unitId','assetId','Q','at','validFrom','validUntil','agreementId','funderId','agreementEvidenceId','agreementValidFrom','agreementValidUntil','totalLimit']);
 w:=gf_fin.ident_field(p,'workspaceId'); j:=gf_fin.ident_field(p,'projectId'); a:=gf_fin.ident_field(p,'agreementId'); f:=gf_fin.ident_field(p,'funderId');
 PERFORM gf_fin.require_grant(w,'Configure',gf_fin.ident_field(p,'openerId'));
 t:=gf_fin.num(p,'at'); vf:=gf_fin.num(p,'validFrom'); vu:=gf_fin.num(p,'validUntil'); af:=gf_fin.num(p,'agreementValidFrom'); au:=gf_fin.num(p,'agreementValidUntil');
 IF NOT(vf<=t AND t<vu AND af<=t AND t<au) THEN RAISE EXCEPTION 'window'; END IF;
 IF gf_fin.is_runtime() THEN accepted:=gf_fin.point_time(t);IF NOT(vf<=accepted AND accepted<vu AND af<=accepted AND accepted<au) THEN RAISE EXCEPTION 'server_open_window';END IF;END IF;
 INSERT INTO gf_fin.project(workspace_id,project_id,profile,currency_id,budget_unit_id,asset_id,quantum,valid_from,valid_until,last_at,clock_mode)
 VALUES(w,j,'dual-adaptive/v1',gf_fin.ident_field(p,'currencyId'),gf_fin.ident_field(p,'unitId'),gf_fin.str(p,'assetId'),gf_fin.num(p,'Q'),vf,vu,t,CASE WHEN gf_fin.is_runtime() THEN 'Server' ELSE 'Logical' END);
 INSERT INTO gf_fin.agreement(workspace_id,project_id,agreement_id,funder_id,version,evidence_id,valid_from,valid_until,total_limit)
 VALUES(w,j,a,f,1,gf_fin.ident_field(p,'agreementEvidenceId'),af,au,gf_fin.num(p,'totalLimit'));
 RETURN jsonb_build_object('status','Configured','head','0','financialExecution',false)||CASE WHEN accepted IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('acceptedAt',accepted::text) END;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.accredit_income(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; s gf_fin.ident; e gf_fin.ident; n integer;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','evidenceId','sourceId','externalRef','commitmentId','agreementId','funderId','refundOwnerId','assetId','amount','creditedAt','evidenceSha256']);
 w:=gf_fin.ident_field(p,'workspaceId'); j:=gf_fin.ident_field(p,'projectId'); s:=gf_fin.ident_field(p,'sourceId'); e:=gf_fin.ident_field(p,'evidenceId');
 PERFORM gf_fin.require_grant(w,'Accredit',s);
 SELECT attestation_count INTO n FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 PERFORM gf_fin.check_project_mode(w,j);
 IF gf_fin.is_runtime() AND gf_fin.num(p,'creditedAt')>gf_fin.now_ms() THEN RAISE EXCEPTION 'future_income';END IF;
 IF n IS NULL OR n>=8192 THEN RAISE EXCEPTION 'attestation_capacity'; END IF;
 INSERT INTO gf_fin.attestation(workspace_id,project_id,evidence_id,source_id,external_ref,commitment_id,agreement_id,funder_id,refund_owner_id,asset_id,amount,credited_at,evidence_sha,accredited_by)
 VALUES(w,j,e,s,gf_fin.ident_field(p,'externalRef'),gf_fin.ident_field(p,'commitmentId'),gf_fin.ident_field(p,'agreementId'),gf_fin.ident_field(p,'funderId'),gf_fin.ident_field(p,'refundOwnerId'),gf_fin.str(p,'assetId'),gf_fin.num(p,'amount'),gf_fin.num(p,'creditedAt'),gf_fin.str(p,'evidenceSha256'),gf_fin.caller(w));
 UPDATE gf_fin.project z SET attestation_count=n+1 WHERE z.workspace_id=w AND z.project_id=j;
 RETURN jsonb_build_object('status','Accredited','evidenceId',e,'financialExecution',false);
END $$;

CREATE OR REPLACE FUNCTION gf_fin.apply_income(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; a gf_fin.ident; i gf_fin.ident; f gf_fin.ident; owner_id gf_fin.ident; e gf_fin.ident; req gf_fin.ident; op text;
 t gf_fin.u64; vf gf_fin.u64; vu gf_fin.u64; amt gf_fin.u64; av gf_fin.u256; cv gf_fin.u256; head_expected gf_fin.u256; ag_e gf_fin.ident;
 pr gf_fin.project%ROWTYPE; ag gf_fin.agreement%ROWTYPE; co gf_fin.commitment%ROWTYPE; ev gf_fin.attestation%ROWTYPE; rc gf_fin.receipt%ROWTYPE; result jsonb; next_version gf_fin.u256; accepted gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','operation','expectedHead','at','commitmentId','agreementId','agreementVersion','agreementEvidenceId','commitmentVersion','funderId','refundOwnerId','amount','validFrom','validUntil','evidenceId']);
 w:=gf_fin.ident_field(p,'workspaceId'); j:=gf_fin.ident_field(p,'projectId'); a:=gf_fin.ident_field(p,'agreementId'); i:=gf_fin.ident_field(p,'commitmentId'); f:=gf_fin.ident_field(p,'funderId'); owner_id:=gf_fin.ident_field(p,'refundOwnerId'); e:=gf_fin.ident_field(p,'evidenceId'); req:=gf_fin.ident_field(p,'requestId'); op:=gf_fin.str(p,'operation');
 t:=gf_fin.num(p,'at'); vf:=gf_fin.num(p,'validFrom'); vu:=gf_fin.num(p,'validUntil'); amt:=gf_fin.num(p,'amount'); av:=gf_fin.num(p,'agreementVersion'); cv:=gf_fin.num(p,'commitmentVersion'); head_expected:=gf_fin.num(p,'expectedHead'); ag_e:=gf_fin.ident_field(p,'agreementEvidenceId');
 IF op NOT IN ('CommitFunds','ExpandFunds') OR amt=0 THEN RAISE EXCEPTION 'operation_or_amount'; END IF;
 PERFORM gf_fin.require_grant(w,'Write',f);
 -- Orden único: facultad, proyecto, filas financieras. Sin I/O externo bajo lock.
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'project'; END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 SELECT * INTO rc FROM gf_fin.receipt z WHERE z.workspace_id=w AND z.project_id=j AND z.login_name=gf_fin.caller(w) AND z.request_id=req;
 IF FOUND THEN
   IF rc.command<>p THEN RAISE EXCEPTION 'idempotency_conflict'; END IF;
   RETURN rc.result;
 END IF;
 IF pr.head<>head_expected OR pr.phase<>'Open' OR t<pr.last_at OR NOT(pr.valid_from<=t AND t<pr.valid_until AND vf<=t AND t<vu) OR pr.income_count>=4096 THEN RAISE EXCEPTION 'head_window_or_limit'; END IF;
 IF gf_fin.is_runtime() THEN accepted:=gf_fin.point_time(t);IF NOT(pr.valid_from<=accepted AND accepted<pr.valid_until AND vf<=accepted AND accepted<vu) THEN RAISE EXCEPTION 'server_income_window';END IF;END IF;
 SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF NOT FOUND OR ag.funder_id<>f OR ag.version<>av OR ag.evidence_id<>ag_e OR NOT(ag.valid_from<=t AND t<ag.valid_until) THEN RAISE EXCEPTION 'agreement'; END IF;
 IF accepted IS NOT NULL AND NOT(ag.valid_from<=accepted AND accepted<ag.valid_until) THEN RAISE EXCEPTION 'server_agreement_window';END IF;
 SELECT * INTO ev FROM gf_fin.attestation z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=e;
 IF NOT FOUND OR ev.commitment_id<>i OR ev.agreement_id<>a OR ev.funder_id<>f OR ev.refund_owner_id<>owner_id OR ev.amount<>amt OR ev.asset_id<>pr.asset_id OR ev.credited_at>t OR ev.accredited_by=gf_fin.caller(w) THEN RAISE EXCEPTION 'income_evidence'; END IF;
 IF EXISTS(SELECT 1 FROM gf_fin.income z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=e) THEN RAISE EXCEPTION 'income_replay'; END IF;
 IF op='CommitFunds' THEN
   IF cv<>0 OR pr.commitment_count>=512 THEN RAISE EXCEPTION 'commitment_limit_or_version'; END IF;
   next_version:=1;
   INSERT INTO gf_fin.commitment VALUES(w,j,i,a,f,owner_id,next_version,vf,vu,'Live',amt,0,0,amt,0);
 ELSE
   SELECT * INTO co FROM gf_fin.commitment z WHERE z.workspace_id=w AND z.project_id=j AND z.commitment_id=i;
   IF NOT FOUND OR co.status<>'Live' OR co.version<>cv OR co.agreement_id<>a OR co.funder_id<>f OR co.refund_owner_id<>owner_id OR co.valid_from<>vf OR co.valid_until<>vu THEN RAISE EXCEPTION 'amplification_identity_or_version'; END IF;
   next_version:=co.version+1;
   UPDATE gf_fin.commitment z SET capital=co.capital+amt,remaining=co.remaining+amt,version=next_version WHERE z.workspace_id=w AND z.project_id=j AND z.commitment_id=i;
 END IF;
 INSERT INTO gf_fin.income VALUES(w,j,e,i,av,ag_e,next_version,amt,t,pr.head,pr.head+1);
 UPDATE gf_fin.project z SET head=pr.head+1,last_at=t,income_count=pr.income_count+1,commitment_count=pr.commitment_count+CASE WHEN op='CommitFunds' THEN 1 ELSE 0 END WHERE z.workspace_id=w AND z.project_id=j;
 result:=jsonb_build_object('status','Accounted','workspaceId',w,'projectId',j,'operation',op,'evidenceId',e,'commitmentId',i,'commitmentVersion',next_version::text,'predecessor',pr.head::text,'successor',(pr.head+1)::text,'amount',amt::text,'institutionalAccounting',true,'externalTransfer',false);
 IF accepted IS NOT NULL THEN result:=result||jsonb_build_object('acceptedAt',accepted::text);END IF;
 INSERT INTO gf_fin.receipt(workspace_id,project_id,login_name,request_id,command,result) VALUES(w,j,gf_fin.caller(w),req,p,result);
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.configure_terms(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; pr gf_fin.project%ROWTYPE; x jsonb; v jsonb; au jsonb; ag gf_fin.agreement%ROWTYPE; a gf_fin.ident; t numeric; n integer; policy jsonb; initial_agreements jsonb; accepted gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','openerId','rate','agreements','needs','categories','relations','bases','rules','revisionPolicies','closingActors']);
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
  PERFORM gf_fin.fields(policy,ARRAY['agreementId','policyId','version','validFrom','validUntil','grants']);a:=gf_fin.ident_field(policy,'agreementId');PERFORM gf_fin.ident_field(policy,'policyId');
  IF gf_fin.num(policy,'version')<>1 OR NOT gf_fin.window_ok(policy,t,t+1) THEN RAISE EXCEPTION 'policy_initial';END IF;
  INSERT INTO gf_fin.revision_policy VALUES(w,j,a,policy);
  FOR x IN SELECT value FROM jsonb_array_elements(gf_fin.arr(policy,'grants',512)) LOOP
   PERFORM gf_fin.fields(x,ARRAY['partyId','actorId','grantId','action','validFrom','validUntil']);
   IF gf_fin.str(x,'action')<>'ReviseAgreementLimits' OR NOT(gf_fin.num(policy,'validFrom')<=gf_fin.num(x,'validFrom') AND gf_fin.num(x,'validFrom')<gf_fin.num(x,'validUntil') AND gf_fin.num(x,'validUntil')<=gf_fin.num(policy,'validUntil')) THEN RAISE EXCEPTION 'grant_window';END IF;
   INSERT INTO gf_fin.revision_grant VALUES(w,j,a,gf_fin.ident_field(x,'partyId'),gf_fin.ident_field(x,'actorId'),gf_fin.ident_field(x,'grantId'),gf_fin.num(x,'validFrom'),gf_fin.num(x,'validUntil'));
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM gf_fin.revision_grant g JOIN gf_fin.agreement z USING(workspace_id,project_id,agreement_id) WHERE g.workspace_id=w AND g.project_id=j AND g.agreement_id=a AND g.party_id=z.funder_id) THEN RAISE EXCEPTION 'funder_party';END IF;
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

CREATE OR REPLACE FUNCTION gf_fin.register_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident; a gf_fin.ident;e gf_fin.ident;c jsonb;pr gf_fin.project%ROWTYPE;vf gf_fin.u64;vu gf_fin.u64; accepted gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['actorId','evidenceId','validFrom','validUntil','command']);c:=p->'command';
 IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR octet_length(c::text)>65536 THEN RAISE EXCEPTION 'consent_command';END IF;
 w:=gf_fin.ident_field(c,'workspaceId');j:=gf_fin.ident_field(c,'projectId');a:=gf_fin.ident_field(p,'actorId');e:=gf_fin.ident_field(p,'evidenceId');vf:=gf_fin.num(p,'validFrom');vu:=gf_fin.num(p,'validUntil');
 PERFORM gf_fin.require_grant(w,'Consent',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR NOT pr.terms_ready OR pr.phase='Closed' OR pr.consent_count>=65536 OR pr.head<>gf_fin.num(c,'expectedHead') OR gf_fin.num(c,'at')<pr.last_at OR NOT(vf<=gf_fin.num(c,'at') AND gf_fin.num(c,'at')<vu) THEN RAISE EXCEPTION 'consent_window_head';END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 IF gf_fin.is_runtime() THEN accepted:=gf_fin.now_ms();IF accepted>=vu OR gf_fin.num(c,'at')<accepted-60000 OR gf_fin.num(c,'at')>accepted+86400000 THEN RAISE EXCEPTION 'server_consent_window';END IF;END IF;
 PERFORM gf_fin.mark_evidence(w,j,e);
 INSERT INTO gf_fin.consent(workspace_id,project_id,evidence_id,actor_id,login_name,command,valid_from,valid_until,used_at) VALUES(w,j,e,a,gf_fin.caller(w),c,vf,vu,NULL);
 UPDATE gf_fin.project z SET consent_count=pr.consent_count+1 WHERE z.workspace_id=w AND z.project_id=j;
 RETURN jsonb_build_object('status','Consented','evidenceId',e,'externalTransfer',false);
END $$;

CREATE OR REPLACE FUNCTION gf_fin.consume_consents(w gf_fin.ident,j gf_fin.ident,p jsonb,ids jsonb,actors text[],t numeric,u numeric,h bigint) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE e jsonb; c gf_fin.consent%ROWTYPE; seen text[]:='{}';out jsonb:='[]';
BEGIN
 IF gf_fin.is_runtime() THEN
  -- Valor instalado sólo por apply_transition después del lock y del control del reloj.
  u:=greatest(u,nullif(current_setting('gf.fin_accepted_at',true),'')::numeric+1);
 END IF;
 IF jsonb_typeof(ids) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'consents';END IF;
 IF actors IS NULL OR jsonb_array_length(ids)<>cardinality(actors) OR cardinality(actors)>512 THEN RAISE EXCEPTION 'consents';END IF;
 FOR e IN SELECT value FROM jsonb_array_elements(ids) ORDER BY value LOOP
  IF jsonb_typeof(e)<>'string' THEN RAISE EXCEPTION 'consent_id';END IF;
  SELECT * INTO c FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=(e#>>'{}')::gf_fin.ident;
  IF NOT FOUND OR (gf_fin.is_runtime() AND floor(extract(epoch FROM c.recorded_at)*1000)>nullif(current_setting('gf.fin_accepted_at',true),'')::numeric) OR c.used_at IS NOT NULL OR c.command<>p OR NOT(c.actor_id=ANY(actors)) OR c.actor_id=ANY(seen) OR NOT(c.valid_from<=t AND u<=c.valid_until) THEN RAISE EXCEPTION 'consent_binding';END IF;
  PERFORM 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=c.login_name AND g.capability='Consent' AND g.actor_id=c.actor_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'consent_revoked';END IF;
  seen:=array_append(seen,c.actor_id::text);out:=out||jsonb_build_array(jsonb_build_object('evidenceId',c.evidence_id,'actorId',c.actor_id,'login',c.login_name,'validFrom',c.valid_from::text,'validUntil',c.valid_until::text));
  UPDATE gf_fin.consent z SET used_at=h WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=c.evidence_id;
 END LOOP;
 RETURN out;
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

CREATE OR REPLACE FUNCTION gf_fin.read_capital(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT jsonb_build_object('workspaceId',p.workspace_id,'projectId',p.project_id,'currencyId',p.currency_id,'unitId',p.budget_unit_id,'assetId',p.asset_id,'Q',p.quantum::text,'lastAt',p.last_at::text,'profile',p.profile,'head',p.head::text,'phase',p.phase,'incomeCount',p.income_count,'commitmentCount',p.commitment_count,'capital',coalesce(sum(c.capital),0)::text,'disbursed',coalesce(sum(c.disbursed),0)::text,'returned',coalesce(sum(c.returned),0)::text,'remaining',coalesce(sum(c.remaining),0)::text,'recognized',coalesce(sum(c.recognized),0)::text,
 'commitments',coalesce(jsonb_agg(jsonb_build_object('commitmentId',c.commitment_id,'agreementId',c.agreement_id,'funderId',c.funder_id,'refundOwnerId',c.refund_owner_id,'version',c.version::text,'capital',c.capital::text,'remaining',c.remaining::text,'disbursed',c.disbursed::text,'returned',c.returned::text,'recognized',c.recognized::text,'validFrom',c.valid_from::text,'validUntil',c.valid_until::text) ORDER BY c.commitment_id) FILTER (WHERE c.commitment_id IS NOT NULL),'[]'::jsonb)) INTO result
 FROM gf_fin.project p LEFT JOIN gf_fin.commitment c USING(workspace_id,project_id) WHERE p.workspace_id=w AND p.project_id=j GROUP BY p.workspace_id,p.project_id;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.read_income(w gf_fin.ident,j gf_fin.ident,e gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT jsonb_build_object('workspaceId',i.workspace_id,'projectId',i.project_id,'evidenceId',i.evidence_id,'commitmentId',i.commitment_id,'agreementId',a.agreement_id,'agreementVersion',i.agreement_version::text,'agreementEvidenceId',i.agreement_evidence_id,'commitmentVersion',i.commitment_version::text,'sourceId',a.source_id,'externalRef',a.external_ref,'funderId',a.funder_id,'refundOwnerId',a.refund_owner_id,'assetId',a.asset_id,'amount',i.amount::text,'attestedAmount',a.amount::text,'creditedAt',a.credited_at::text,'appliedAt',i.applied_at::text,'evidenceSha256',a.evidence_sha,'accreditedBy',a.accredited_by,'predecessor',i.predecessor::text,'successor',i.successor::text) INTO result
 FROM gf_fin.income i JOIN gf_fin.attestation a USING(workspace_id,project_id,evidence_id) WHERE i.workspace_id=w AND i.project_id=j AND i.evidence_id=e;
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
 'rules',coalesce((SELECT jsonb_agg(r.body||jsonb_build_object('amount',r.amount::text) ORDER BY r.rule_id) FROM gf_fin.financial_rule r WHERE r.workspace_id=w AND r.project_id=j),'[]'::jsonb)) INTO result
 FROM gf_fin.project p WHERE p.workspace_id=w AND p.project_id=j;RETURN result;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.read_genesis(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT z.body INTO result FROM gf_fin.genesis_terms z WHERE z.workspace_id=w AND z.project_id=j;RETURN result;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.read_transition(w gf_fin.ident,j gf_fin.ident,h bigint) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT jsonb_build_object('successor',z.successor::text,'command',z.command,'evidence',z.evidence,'effects',z.effects) INTO result FROM gf_fin.transition z WHERE z.workspace_id=w AND z.project_id=j AND z.successor=h;RETURN result;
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
 'rules',coalesce((SELECT jsonb_agg(jsonb_build_object('rule',r.body,'base',jsonb_build_object('baseId',b.base_id,'version',b.version::text,'amount',b.amount::text)) ORDER BY r.rule_id) FROM gf_fin.financial_rule r JOIN gf_fin.rule_base b ON b.workspace_id=r.workspace_id AND b.project_id=r.project_id AND b.base_id=(r.body->>'baseId') AND b.version=(r.body->>'baseVersion')::numeric WHERE r.workspace_id=w AND r.project_id=j),'[]'::jsonb)) INTO result
 FROM gf_fin.project p WHERE p.workspace_id=w AND p.project_id=j AND p.terms_ready;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.read_receipt(w gf_fin.ident,j gf_fin.ident,r gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text:=gf_fin.caller(w); result jsonb;BEGIN
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT z.result INTO result FROM gf_fin.receipt z WHERE z.workspace_id=w AND z.project_id=j AND z.login_name=actor AND z.request_id=r;
 RETURN result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
COMMIT;
