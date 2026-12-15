-- GF-CORE-10A. Instalar únicamente en una base nueva de ensayo.
-- No instala sobre gf_lab ni presupone custodia. Operador institucional confiable.
BEGIN;
CREATE ROLE gf_fin_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE gf_fin_config NOLOGIN;
CREATE ROLE gf_fin_attestor NOLOGIN;
CREATE ROLE gf_fin_writer NOLOGIN;
CREATE ROLE gf_fin_reader NOLOGIN;
CREATE SCHEMA gf_fin AUTHORIZATION gf_fin_owner;
REVOKE ALL ON SCHEMA gf_fin FROM PUBLIC;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE DOMAIN gf_fin.ident AS text COLLATE "C" CHECK (length(VALUE) BETWEEN 1 AND 128 AND VALUE !~ '[^A-Za-z0-9._:-]');
CREATE DOMAIN gf_fin.u64 AS numeric CHECK (VALUE=trunc(VALUE) AND VALUE BETWEEN 0 AND 18446744073709551615);
CREATE DOMAIN gf_fin.u256 AS numeric CHECK (VALUE=trunc(VALUE) AND VALUE BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935);
CREATE TABLE gf_fin.scope_grant (
 workspace_id gf_fin.ident NOT NULL, login_name name NOT NULL, capability text NOT NULL CHECK(capability IN ('Configure','Accredit','Write','Read')), actor_id gf_fin.ident NOT NULL,
 PRIMARY KEY(workspace_id,login_name,capability,actor_id)
);
CREATE TABLE gf_fin.project (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL,
 profile text NOT NULL CHECK(profile='dual-adaptive/v1'), currency_id gf_fin.ident NOT NULL, budget_unit_id gf_fin.ident NOT NULL,
 asset_id text NOT NULL CHECK(asset_id='lovelace'), quantum gf_fin.u64 NOT NULL CHECK(quantum>0),
 valid_from gf_fin.u64 NOT NULL, valid_until gf_fin.u64 NOT NULL, last_at gf_fin.u64 NOT NULL,
 phase text NOT NULL DEFAULT 'Open' CHECK(phase IN ('Open','Closing','Closed')),
 head bigint NOT NULL DEFAULT 0 CHECK(head>=0), commitment_count integer NOT NULL DEFAULT 0 CHECK(commitment_count BETWEEN 0 AND 512), income_count integer NOT NULL DEFAULT 0 CHECK(income_count BETWEEN 0 AND 4096), attestation_count integer NOT NULL DEFAULT 0 CHECK(attestation_count BETWEEN 0 AND 8192),
 PRIMARY KEY(workspace_id,project_id), CHECK(valid_from<valid_until AND last_at>=valid_from)
);
CREATE TABLE gf_fin.agreement (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, agreement_id gf_fin.ident NOT NULL, funder_id gf_fin.ident NOT NULL,
 version gf_fin.u256 NOT NULL CHECK(version>0), evidence_id gf_fin.ident NOT NULL,
 valid_from gf_fin.u64 NOT NULL, valid_until gf_fin.u64 NOT NULL,
 total_limit gf_fin.u256 NOT NULL, spent gf_fin.u256 NOT NULL DEFAULT 0,
 PRIMARY KEY(workspace_id,project_id,agreement_id), UNIQUE(workspace_id,project_id,agreement_id,funder_id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project, CHECK(valid_from<valid_until)
);
CREATE TABLE gf_fin.commitment (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, commitment_id gf_fin.ident NOT NULL,
 agreement_id gf_fin.ident NOT NULL, funder_id gf_fin.ident NOT NULL, refund_owner_id gf_fin.ident NOT NULL,
 version gf_fin.u256 NOT NULL CHECK(version>0), valid_from gf_fin.u64 NOT NULL, valid_until gf_fin.u64 NOT NULL,
 status text NOT NULL CHECK(status IN ('Live','Retired')), capital gf_fin.u64 NOT NULL CHECK(capital>0), disbursed gf_fin.u64 NOT NULL, returned gf_fin.u64 NOT NULL, remaining gf_fin.u64 NOT NULL, recognized gf_fin.u256 NOT NULL,
 PRIMARY KEY(workspace_id,project_id,commitment_id),
 FOREIGN KEY(workspace_id,project_id,agreement_id,funder_id) REFERENCES gf_fin.agreement(workspace_id,project_id,agreement_id,funder_id),
 CHECK(valid_from<valid_until AND capital=disbursed+returned+remaining AND (status='Live' OR remaining=0))
);
CREATE TABLE gf_fin.attestation (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, evidence_id gf_fin.ident NOT NULL,
 source_id gf_fin.ident NOT NULL, external_ref gf_fin.ident NOT NULL, commitment_id gf_fin.ident NOT NULL,
 agreement_id gf_fin.ident NOT NULL, funder_id gf_fin.ident NOT NULL, refund_owner_id gf_fin.ident NOT NULL,
 asset_id text NOT NULL CHECK(asset_id='lovelace'), amount gf_fin.u64 NOT NULL CHECK(amount>0), credited_at gf_fin.u64 NOT NULL,
 evidence_sha text NOT NULL CHECK(length(evidence_sha)=64 AND evidence_sha !~ '[^0-9a-f]'), accredited_by name NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,project_id,evidence_id), UNIQUE(source_id,external_ref),
 FOREIGN KEY(workspace_id,project_id,agreement_id,funder_id) REFERENCES gf_fin.agreement(workspace_id,project_id,agreement_id,funder_id)
);
CREATE TABLE gf_fin.income (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, evidence_id gf_fin.ident NOT NULL, commitment_id gf_fin.ident NOT NULL,
 agreement_version gf_fin.u256 NOT NULL, agreement_evidence_id gf_fin.ident NOT NULL, commitment_version gf_fin.u256 NOT NULL,
 amount gf_fin.u64 NOT NULL CHECK(amount>0), applied_at gf_fin.u64 NOT NULL, predecessor bigint NOT NULL CHECK(predecessor>=0), successor bigint NOT NULL CHECK(successor=predecessor+1),
 PRIMARY KEY(workspace_id,project_id,evidence_id), UNIQUE(workspace_id,project_id,successor),
 FOREIGN KEY(workspace_id,project_id,evidence_id) REFERENCES gf_fin.attestation,
 FOREIGN KEY(workspace_id,project_id,commitment_id) REFERENCES gf_fin.commitment
);
CREATE INDEX income_commitment ON gf_fin.income(workspace_id,project_id,commitment_id,successor);
CREATE TABLE gf_fin.receipt (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, login_name name NOT NULL, request_id gf_fin.ident NOT NULL,
 command jsonb NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,project_id,login_name,request_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project
);
-- La entrada de cantidades es textual; numeric sin escala forzada no redondea.
CREATE FUNCTION gf_fin.fields(p jsonb, keys text[]) RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'shape'; END IF;
 IF NOT (p ?& keys) OR (SELECT count(*) FROM jsonb_object_keys(p))<>cardinality(keys) THEN RAISE EXCEPTION 'shape'; END IF;
END $$;
CREATE FUNCTION gf_fin.str(p jsonb,k text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF jsonb_typeof(p->k) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'string:%',k; END IF;
 RETURN p->>k;
END $$;
CREATE FUNCTION gf_fin.ident_field(p jsonb,k text) RETURNS gf_fin.ident LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$ SELECT gf_fin.str(p,k)::gf_fin.ident $$;
CREATE FUNCTION gf_fin.num(p jsonb,k text) RETURNS gf_fin.u256 LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE v text:=gf_fin.str(p,k);
BEGIN
 IF length(v)>78 OR v='' OR v ~ '[^0-9]' OR (length(v)>1 AND left(v,1)='0') THEN RAISE EXCEPTION 'integer:%',k; END IF;
 RETURN v::numeric::gf_fin.u256;
END $$;
CREATE FUNCTION gf_fin.require_grant(w gf_fin.ident, cap text, actor gf_fin.ident) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=session_user AND g.capability=cap AND g.actor_id=actor FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501'; END IF;
END $$;
-- Apertura administrativa acotada: un acuerdo inicial. No constituye capital.
CREATE FUNCTION gf_fin.open_capital_project(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; a gf_fin.ident; f gf_fin.ident; t gf_fin.u64; vf gf_fin.u64; vu gf_fin.u64; af gf_fin.u64; au gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','openerId','currencyId','unitId','assetId','Q','at','validFrom','validUntil','agreementId','funderId','agreementEvidenceId','agreementValidFrom','agreementValidUntil','totalLimit']);
 w:=gf_fin.ident_field(p,'workspaceId'); j:=gf_fin.ident_field(p,'projectId'); a:=gf_fin.ident_field(p,'agreementId'); f:=gf_fin.ident_field(p,'funderId');
 PERFORM gf_fin.require_grant(w,'Configure',gf_fin.ident_field(p,'openerId'));
 t:=gf_fin.num(p,'at'); vf:=gf_fin.num(p,'validFrom'); vu:=gf_fin.num(p,'validUntil'); af:=gf_fin.num(p,'agreementValidFrom'); au:=gf_fin.num(p,'agreementValidUntil');
 IF NOT(vf<=t AND t<vu AND af<=t AND t<au) THEN RAISE EXCEPTION 'window'; END IF;
 INSERT INTO gf_fin.project(workspace_id,project_id,profile,currency_id,budget_unit_id,asset_id,quantum,valid_from,valid_until,last_at)
 VALUES(w,j,'dual-adaptive/v1',gf_fin.ident_field(p,'currencyId'),gf_fin.ident_field(p,'unitId'),gf_fin.str(p,'assetId'),gf_fin.num(p,'Q'),vf,vu,t);
 INSERT INTO gf_fin.agreement(workspace_id,project_id,agreement_id,funder_id,version,evidence_id,valid_from,valid_until,total_limit)
 VALUES(w,j,a,f,1,gf_fin.ident_field(p,'agreementEvidenceId'),af,au,gf_fin.num(p,'totalLimit'));
 RETURN jsonb_build_object('status','Configured','head','0','financialExecution',false);
END $$;
-- Atestación de un hecho externo por un rol diferente del aplicador.
-- No consulta al proveedor externo ni prueba custodia por sí misma.
CREATE FUNCTION gf_fin.accredit_income(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; s gf_fin.ident; e gf_fin.ident; n integer;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','evidenceId','sourceId','externalRef','commitmentId','agreementId','funderId','refundOwnerId','assetId','amount','creditedAt','evidenceSha256']);
 w:=gf_fin.ident_field(p,'workspaceId'); j:=gf_fin.ident_field(p,'projectId'); s:=gf_fin.ident_field(p,'sourceId'); e:=gf_fin.ident_field(p,'evidenceId');
 PERFORM gf_fin.require_grant(w,'Accredit',s);
 SELECT attestation_count INTO n FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR n>=8192 THEN RAISE EXCEPTION 'attestation_capacity'; END IF;
 INSERT INTO gf_fin.attestation(workspace_id,project_id,evidence_id,source_id,external_ref,commitment_id,agreement_id,funder_id,refund_owner_id,asset_id,amount,credited_at,evidence_sha,accredited_by)
 VALUES(w,j,e,s,gf_fin.ident_field(p,'externalRef'),gf_fin.ident_field(p,'commitmentId'),gf_fin.ident_field(p,'agreementId'),gf_fin.ident_field(p,'funderId'),gf_fin.ident_field(p,'refundOwnerId'),gf_fin.str(p,'assetId'),gf_fin.num(p,'amount'),gf_fin.num(p,'creditedAt'),gf_fin.str(p,'evidenceSha256'),session_user);
 UPDATE gf_fin.project z SET attestation_count=n+1 WHERE z.workspace_id=w AND z.project_id=j;
 RETURN jsonb_build_object('status','Accredited','evidenceId',e,'financialExecution',false);
END $$;
CREATE FUNCTION gf_fin.apply_income(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; a gf_fin.ident; i gf_fin.ident; f gf_fin.ident; owner_id gf_fin.ident; e gf_fin.ident; req gf_fin.ident; op text;
 t gf_fin.u64; vf gf_fin.u64; vu gf_fin.u64; amt gf_fin.u64; av gf_fin.u256; cv gf_fin.u256; head_expected gf_fin.u256; ag_e gf_fin.ident;
 pr gf_fin.project%ROWTYPE; ag gf_fin.agreement%ROWTYPE; co gf_fin.commitment%ROWTYPE; ev gf_fin.attestation%ROWTYPE; rc gf_fin.receipt%ROWTYPE; result jsonb; next_version gf_fin.u256;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','operation','expectedHead','at','commitmentId','agreementId','agreementVersion','agreementEvidenceId','commitmentVersion','funderId','refundOwnerId','amount','validFrom','validUntil','evidenceId']);
 w:=gf_fin.ident_field(p,'workspaceId'); j:=gf_fin.ident_field(p,'projectId'); a:=gf_fin.ident_field(p,'agreementId'); i:=gf_fin.ident_field(p,'commitmentId'); f:=gf_fin.ident_field(p,'funderId'); owner_id:=gf_fin.ident_field(p,'refundOwnerId'); e:=gf_fin.ident_field(p,'evidenceId'); req:=gf_fin.ident_field(p,'requestId'); op:=gf_fin.str(p,'operation');
 t:=gf_fin.num(p,'at'); vf:=gf_fin.num(p,'validFrom'); vu:=gf_fin.num(p,'validUntil'); amt:=gf_fin.num(p,'amount'); av:=gf_fin.num(p,'agreementVersion'); cv:=gf_fin.num(p,'commitmentVersion'); head_expected:=gf_fin.num(p,'expectedHead'); ag_e:=gf_fin.ident_field(p,'agreementEvidenceId');
 IF op NOT IN ('CommitFunds','ExpandFunds') OR amt=0 THEN RAISE EXCEPTION 'operation_or_amount'; END IF;
 PERFORM gf_fin.require_grant(w,'Write',f);
 -- Orden único: facultad, proyecto, filas financieras. Sin I/O externo bajo lock.
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'project'; END IF;
 SELECT * INTO rc FROM gf_fin.receipt z WHERE z.workspace_id=w AND z.project_id=j AND z.login_name=session_user AND z.request_id=req;
 IF FOUND THEN
   IF rc.command<>p THEN RAISE EXCEPTION 'idempotency_conflict'; END IF;
   RETURN rc.result;
 END IF;
 IF pr.head<>head_expected OR pr.phase<>'Open' OR t<pr.last_at OR NOT(pr.valid_from<=t AND t<pr.valid_until AND vf<=t AND t<vu) OR pr.income_count>=4096 THEN RAISE EXCEPTION 'head_window_or_limit'; END IF;
 SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF NOT FOUND OR ag.funder_id<>f OR ag.version<>av OR ag.evidence_id<>ag_e OR NOT(ag.valid_from<=t AND t<ag.valid_until) THEN RAISE EXCEPTION 'agreement'; END IF;
 SELECT * INTO ev FROM gf_fin.attestation z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=e;
 IF NOT FOUND OR ev.commitment_id<>i OR ev.agreement_id<>a OR ev.funder_id<>f OR ev.refund_owner_id<>owner_id OR ev.amount<>amt OR ev.asset_id<>pr.asset_id OR ev.credited_at>t OR ev.accredited_by=session_user THEN RAISE EXCEPTION 'income_evidence'; END IF;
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
 INSERT INTO gf_fin.receipt(workspace_id,project_id,login_name,request_id,command,result) VALUES(w,j,session_user,req,p,result);
 RETURN result;
END $$;
CREATE FUNCTION gf_fin.read_capital(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=session_user AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('workspaceId',p.workspace_id,'projectId',p.project_id,'currencyId',p.currency_id,'unitId',p.budget_unit_id,'assetId',p.asset_id,'Q',p.quantum::text,'lastAt',p.last_at::text,'profile',p.profile,'head',p.head::text,'phase',p.phase,'incomeCount',p.income_count,'commitmentCount',p.commitment_count,'capital',coalesce(sum(c.capital),0)::text,'disbursed',coalesce(sum(c.disbursed),0)::text,'returned',coalesce(sum(c.returned),0)::text,'remaining',coalesce(sum(c.remaining),0)::text,'recognized',coalesce(sum(c.recognized),0)::text,
 'commitments',coalesce(jsonb_agg(jsonb_build_object('commitmentId',c.commitment_id,'agreementId',c.agreement_id,'funderId',c.funder_id,'refundOwnerId',c.refund_owner_id,'version',c.version::text,'capital',c.capital::text,'remaining',c.remaining::text,'disbursed',c.disbursed::text,'returned',c.returned::text,'recognized',c.recognized::text,'validFrom',c.valid_from::text,'validUntil',c.valid_until::text) ORDER BY c.commitment_id) FILTER (WHERE c.commitment_id IS NOT NULL),'[]'::jsonb)) INTO result
 FROM gf_fin.project p LEFT JOIN gf_fin.commitment c USING(workspace_id,project_id) WHERE p.workspace_id=w AND p.project_id=j GROUP BY p.workspace_id,p.project_id;
 RETURN result;
END $$;
-- Evidencia puntual de un ingreso aplicado; no escanea el historial en la cabecera.
CREATE FUNCTION gf_fin.read_income(w gf_fin.ident,j gf_fin.ident,e gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=session_user AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('workspaceId',i.workspace_id,'projectId',i.project_id,'evidenceId',i.evidence_id,'commitmentId',i.commitment_id,'agreementId',a.agreement_id,'agreementVersion',i.agreement_version::text,'agreementEvidenceId',i.agreement_evidence_id,'commitmentVersion',i.commitment_version::text,'sourceId',a.source_id,'externalRef',a.external_ref,'funderId',a.funder_id,'refundOwnerId',a.refund_owner_id,'assetId',a.asset_id,'amount',i.amount::text,'attestedAmount',a.amount::text,'creditedAt',a.credited_at::text,'appliedAt',i.applied_at::text,'evidenceSha256',a.evidence_sha,'accreditedBy',a.accredited_by,'predecessor',i.predecessor::text,'successor',i.successor::text) INTO result
 FROM gf_fin.income i JOIN gf_fin.attestation a USING(workspace_id,project_id,evidence_id) WHERE i.workspace_id=w AND i.project_id=j AND i.evidence_id=e;
 RETURN result;
END $$;
-- Consulta acotada al mismo login de ejecución. No devuelve el comando sensible.
CREATE FUNCTION gf_fin.read_receipt(w gf_fin.ident,j gf_fin.ident,r gf_fin.ident) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT result FROM gf_fin.receipt WHERE workspace_id=w AND project_id=j AND login_name=session_user AND request_id=r
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
GRANT USAGE ON SCHEMA gf_fin TO gf_fin_config,gf_fin_attestor,gf_fin_writer,gf_fin_reader;
GRANT EXECUTE ON FUNCTION gf_fin.open_capital_project(jsonb) TO gf_fin_config;
GRANT EXECUTE ON FUNCTION gf_fin.accredit_income(jsonb) TO gf_fin_attestor;
GRANT EXECUTE ON FUNCTION gf_fin.apply_income(jsonb),gf_fin.read_receipt(gf_fin.ident,gf_fin.ident,gf_fin.ident) TO gf_fin_writer;
GRANT EXECUTE ON FUNCTION gf_fin.read_capital(gf_fin.ident,gf_fin.ident),gf_fin.read_income(gf_fin.ident,gf_fin.ident,gf_fin.ident) TO gf_fin_reader;
COMMIT;
