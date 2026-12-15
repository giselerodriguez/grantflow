-- GF-CORE-10B. Migración aditiva sobre 001, exclusivamente laboratorio financiero.
BEGIN;
CREATE ROLE gf_fin_consenter NOLOGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
ALTER TABLE gf_fin.scope_grant DROP CONSTRAINT scope_grant_capability_check;
ALTER TABLE gf_fin.scope_grant ADD CHECK(capability IN ('Configure','Accredit','Write','Read','Consent','Execute'));
ALTER TABLE gf_fin.project ADD COLUMN terms_ready boolean NOT NULL DEFAULT false, ADD COLUMN consent_count integer NOT NULL DEFAULT 0 CHECK(consent_count BETWEEN 0 AND 65536), ADD COLUMN order_count integer NOT NULL DEFAULT 0 CHECK(order_count BETWEEN 0 AND 4096), ADD COLUMN line_count integer NOT NULL DEFAULT 0 CHECK(line_count BETWEEN 0 AND 65536);
-- No migrar implícitamente un corte 10A ya fondeado; esta migración se ensaya en una base nueva.
DO $$ BEGIN IF EXISTS(SELECT 1 FROM gf_fin.project WHERE head<>0 OR attestation_count<>0) THEN RAISE EXCEPTION 'legacy_funded_project_requires_explicit_migration';END IF;END $$;
CREATE FUNCTION gf_fin.require_terms_trigger() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.project z WHERE z.workspace_id=NEW.workspace_id AND z.project_id=NEW.project_id AND z.terms_ready AND z.phase='Open') THEN RAISE EXCEPTION 'terms_required';END IF;
 IF EXISTS(SELECT 1 FROM gf_fin.version_evidence z WHERE z.workspace_id=NEW.workspace_id AND z.project_id=NEW.project_id AND z.evidence_id=NEW.evidence_id) THEN RAISE EXCEPTION 'evidence_identity';END IF;
 RETURN NEW;
END $$;
CREATE TABLE gf_fin.rate_current (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, body jsonb NOT NULL, factor gf_fin.u256 NOT NULL CHECK(factor>0), PRIMARY KEY(workspace_id,project_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project);
CREATE TABLE gf_fin.need (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, need_id gf_fin.ident NOT NULL, category_id gf_fin.ident NOT NULL, beneficiary_id gf_fin.ident NOT NULL, recipient_id gf_fin.ident NOT NULL, valuation_authority gf_fin.ident NOT NULL, authorization_authority gf_fin.ident NOT NULL, coverage text NOT NULL CHECK(coverage IN ('PARTIAL_ALLOWED','FULL_REQUIRED')), valuation jsonb NOT NULL, authorization_body jsonb NOT NULL, paid gf_fin.u256 NOT NULL DEFAULT 0,
 PRIMARY KEY(workspace_id,project_id,need_id), UNIQUE(workspace_id,project_id,need_id,category_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project);
CREATE TABLE gf_fin.category_limit (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, agreement_id gf_fin.ident NOT NULL, category_id gf_fin.ident NOT NULL, maximum gf_fin.u256 NOT NULL, spent gf_fin.u256 NOT NULL DEFAULT 0,
 PRIMARY KEY(workspace_id,project_id,agreement_id,category_id), FOREIGN KEY(workspace_id,project_id,agreement_id) REFERENCES gf_fin.agreement);
CREATE TABLE gf_fin.need_limit (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, agreement_id gf_fin.ident NOT NULL, need_id gf_fin.ident NOT NULL, category_id gf_fin.ident NOT NULL, maximum gf_fin.u256 NOT NULL, spent gf_fin.u256 NOT NULL DEFAULT 0,
 PRIMARY KEY(workspace_id,project_id,agreement_id,need_id), FOREIGN KEY(workspace_id,project_id,agreement_id,category_id) REFERENCES gf_fin.category_limit, FOREIGN KEY(workspace_id,project_id,need_id,category_id) REFERENCES gf_fin.need(workspace_id,project_id,need_id,category_id));
CREATE TABLE gf_fin.rule_base (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, base_id gf_fin.ident NOT NULL, version gf_fin.u256 NOT NULL CHECK(version>0), amount gf_fin.u256 NOT NULL,
 PRIMARY KEY(workspace_id,project_id,base_id,version), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project);
CREATE TABLE gf_fin.financial_rule (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, rule_id gf_fin.ident NOT NULL, agreement_id gf_fin.ident NOT NULL, scope_kind text NOT NULL, scope_id gf_fin.ident NOT NULL, body jsonb NOT NULL, amount gf_fin.u256 NOT NULL, effect text NOT NULL, valid_from gf_fin.u64 NOT NULL, valid_until gf_fin.u64 NOT NULL,
 PRIMARY KEY(workspace_id,project_id,rule_id), FOREIGN KEY(workspace_id,project_id,agreement_id) REFERENCES gf_fin.agreement);
CREATE INDEX rule_scope ON gf_fin.financial_rule(workspace_id,project_id,agreement_id,scope_kind,scope_id) WHERE effect='AuthorizationMaximum';
CREATE TABLE gf_fin.revision_policy (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, agreement_id gf_fin.ident NOT NULL, body jsonb NOT NULL,
 PRIMARY KEY(workspace_id,project_id,agreement_id), FOREIGN KEY(workspace_id,project_id,agreement_id) REFERENCES gf_fin.agreement);
CREATE TABLE gf_fin.genesis_terms (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, body jsonb NOT NULL, PRIMARY KEY(workspace_id,project_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project);
CREATE TABLE gf_fin.revision_grant (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, agreement_id gf_fin.ident NOT NULL, party_id gf_fin.ident NOT NULL, actor_id gf_fin.ident NOT NULL, grant_id gf_fin.ident NOT NULL, valid_from gf_fin.u64 NOT NULL, valid_until gf_fin.u64 NOT NULL CHECK(valid_from<valid_until), PRIMARY KEY(workspace_id,project_id,agreement_id,party_id), UNIQUE(workspace_id,project_id,agreement_id,actor_id), UNIQUE(workspace_id,project_id,agreement_id,grant_id), FOREIGN KEY(workspace_id,project_id,agreement_id) REFERENCES gf_fin.revision_policy);
CREATE TABLE gf_fin.closing_authority (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, actor_id gf_fin.ident NOT NULL, PRIMARY KEY(workspace_id,project_id,actor_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project);
CREATE TABLE gf_fin.version_evidence (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, evidence_id gf_fin.ident NOT NULL, PRIMARY KEY(workspace_id,project_id,evidence_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project);
-- El actor autenticado acepta el comando exacto y su predecesor; no es un hash aportado por el ejecutor.
CREATE TABLE gf_fin.consent (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, evidence_id gf_fin.ident NOT NULL, actor_id gf_fin.ident NOT NULL, login_name name NOT NULL, command jsonb NOT NULL, valid_from gf_fin.u64 NOT NULL, valid_until gf_fin.u64 NOT NULL CHECK(valid_from<valid_until), used_at bigint,
 PRIMARY KEY(workspace_id,project_id,evidence_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project);
CREATE TRIGGER attestation_terms BEFORE INSERT ON gf_fin.attestation FOR EACH ROW EXECUTE FUNCTION gf_fin.require_terms_trigger();
CREATE TRIGGER income_terms BEFORE INSERT ON gf_fin.income FOR EACH ROW EXECUTE FUNCTION gf_fin.require_terms_trigger();
CREATE TABLE gf_fin.transition (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, successor bigint NOT NULL, operation text NOT NULL, at gf_fin.u64 NOT NULL, order_id gf_fin.ident, command jsonb NOT NULL, evidence jsonb NOT NULL, effects jsonb NOT NULL, PRIMARY KEY(workspace_id,project_id,successor), UNIQUE(workspace_id,project_id,order_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project);
CREATE FUNCTION gf_fin.arr(p jsonb,k text,n integer) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
BEGIN IF jsonb_typeof(p->k) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'array:%',k; END IF; IF jsonb_array_length(p->k)>n THEN RAISE EXCEPTION 'cardinality:%',k; END IF; RETURN p->k; END $$;
CREATE FUNCTION gf_fin.window_ok(p jsonb,t numeric,u numeric) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$ SELECT gf_fin.num(p,'validFrom')::gf_fin.u64<=t AND t<u AND u<=gf_fin.num(p,'validUntil')::gf_fin.u64 $$;
CREATE FUNCTION gf_fin.gcd(a numeric,b numeric) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$ DECLARE r numeric; BEGIN WHILE b<>0 LOOP r:=mod(a,b); a:=b;b:=r; END LOOP; RETURN a; END $$;
CREATE FUNCTION gf_fin.factor(p jsonb,Q gf_fin.u64) RETURNS gf_fin.u256 LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE a gf_fin.u64; b gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['rateId','sourceId','authorityId','evidenceId','version','p','q','validFrom','validUntil']);
 PERFORM gf_fin.ident_field(p,'rateId'),gf_fin.ident_field(p,'sourceId'),gf_fin.ident_field(p,'authorityId'),gf_fin.ident_field(p,'evidenceId');
 IF gf_fin.num(p,'version')::gf_fin.u64=0 OR gf_fin.num(p,'validFrom')::gf_fin.u64>=gf_fin.num(p,'validUntil')::gf_fin.u64 THEN RAISE EXCEPTION 'rate_window'; END IF;
 a:=gf_fin.num(p,'p');b:=gf_fin.num(p,'q'); IF a=0 OR b=0 OR mod(Q,b)<>0 OR gf_fin.gcd(a,b)<>1 THEN RAISE EXCEPTION 'rate_fraction'; END IF;
 RETURN a*div(Q,b);
END $$;
CREATE FUNCTION gf_fin.formula(f jsonb,b gf_fin.u256,rounding text) RETURNS gf_fin.u256 LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE k text:=gf_fin.str(f,'kind'); p gf_fin.u256;q gf_fin.u256;r numeric;
BEGIN
 IF rounding NOT IN ('FLOOR','CEIL') THEN RAISE EXCEPTION 'rounding'; END IF;
 IF k='FIXED' THEN PERFORM gf_fin.fields(f,ARRAY['kind','amount']);RETURN gf_fin.num(f,'amount'); END IF;
 IF k='PERCENTAGE' THEN PERFORM gf_fin.fields(f,ARRAY['kind','p','q']); ELSIF k='CAPPED_PERCENTAGE' THEN PERFORM gf_fin.fields(f,ARRAY['kind','p','q','cap']); ELSE RAISE EXCEPTION 'formula'; END IF;
 p:=gf_fin.num(f,'p');q:=gf_fin.num(f,'q');IF q=0 OR p>q OR gf_fin.gcd(p,q)<>1 THEN RAISE EXCEPTION 'fraction'; END IF;
 r:=div(b*p,q);IF rounding='CEIL' AND mod(b*p,q)<>0 THEN r:=r+1; END IF;
 IF k='CAPPED_PERCENTAGE' THEN r:=least(r,gf_fin.num(f,'cap')); END IF;RETURN r;
END $$;
CREATE FUNCTION gf_fin.mark_evidence(w gf_fin.ident,j gf_fin.ident,e gf_fin.ident) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM gf_fin.attestation z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=e) THEN RAISE EXCEPTION 'evidence_identity';END IF;
 INSERT INTO gf_fin.version_evidence VALUES(w,j,e);END $$;
CREATE FUNCTION gf_fin.check_valuation(v jsonb) RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$ BEGIN
 PERFORM gf_fin.fields(v,ARRAY['version','evidenceId','amount','validFrom','validUntil']);PERFORM gf_fin.ident_field(v,'evidenceId'),gf_fin.num(v,'amount');
 IF gf_fin.num(v,'version')::gf_fin.u64=0 OR gf_fin.num(v,'validFrom')::gf_fin.u64>=gf_fin.num(v,'validUntil')::gf_fin.u64 THEN RAISE EXCEPTION 'valuation'; END IF; END $$;
CREATE FUNCTION gf_fin.check_authorization(a jsonb,v jsonb) RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$ BEGIN
 PERFORM gf_fin.fields(a,ARRAY['version','evidenceId','limit','valuationVersion','valuationEvidenceId','validFrom','validUntil']);PERFORM gf_fin.ident_field(a,'evidenceId'),gf_fin.num(a,'limit');
 IF gf_fin.num(a,'version')::gf_fin.u64=0 OR gf_fin.num(a,'validFrom')::gf_fin.u64>=gf_fin.num(a,'validUntil')::gf_fin.u64 OR a->'valuationVersion' IS DISTINCT FROM v->'version' OR a->'valuationEvidenceId' IS DISTINCT FROM v->'evidenceId' THEN RAISE EXCEPTION 'authorization'; END IF; END $$;
CREATE FUNCTION gf_fin.install_rule(w gf_fin.ident,j gf_fin.ident,r jsonb) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE ag gf_fin.agreement%ROWTYPE; b gf_fin.rule_base%ROWTYPE; a gf_fin.ident; sk text; si gf_fin.ident; ef text; vf gf_fin.u64;vu gf_fin.u64; ex jsonb; val gf_fin.u256;
BEGIN
 PERFORM gf_fin.fields(r,ARRAY['ruleId','version','agreementId','scopeKind','scopeId','baseId','baseVersion','authorityId','evidenceId','validFrom','validUntil','effect','formula','rounding','exigibility']);
 a:=gf_fin.ident_field(r,'agreementId');sk:=gf_fin.str(r,'scopeKind');si:=gf_fin.ident_field(r,'scopeId');ef:=gf_fin.str(r,'effect');vf:=gf_fin.num(r,'validFrom');vu:=gf_fin.num(r,'validUntil');
 SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF NOT FOUND OR ag.funder_id<>gf_fin.ident_field(r,'authorityId') OR gf_fin.num(r,'version')=0 OR vf>=vu THEN RAISE EXCEPTION 'rule_authority'; END IF;
 SELECT * INTO b FROM gf_fin.rule_base z WHERE z.workspace_id=w AND z.project_id=j AND z.base_id=gf_fin.ident_field(r,'baseId') AND z.version=gf_fin.num(r,'baseVersion');IF NOT FOUND THEN RAISE EXCEPTION 'rule_base'; END IF;
 IF NOT ((sk='Agreement' AND si=a) OR (sk='Category' AND EXISTS(SELECT 1 FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a AND z.category_id=si)) OR (sk='Need' AND EXISTS(SELECT 1 FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a AND z.need_id=si))) THEN RAISE EXCEPTION 'rule_scope'; END IF;
 IF ef='AuthorizationMaximum' THEN IF gf_fin.str(r,'rounding')<>'FLOOR' OR r->'exigibility'<>'null'::jsonb THEN RAISE EXCEPTION 'maximum_rule'; END IF;
 ELSIF ef='ContributionObligation' THEN ex:=r->'exigibility';PERFORM gf_fin.fields(ex,ARRAY['conditionId','exigibleFrom','dueAt']);PERFORM gf_fin.ident_field(ex,'conditionId');IF gf_fin.num(ex,'exigibleFrom')::gf_fin.u64>gf_fin.num(ex,'dueAt')::gf_fin.u64 THEN RAISE EXCEPTION 'obligation'; END IF;
 ELSE RAISE EXCEPTION 'rule_effect'; END IF;
 val:=gf_fin.formula(r->'formula',b.amount,gf_fin.str(r,'rounding'));
 PERFORM gf_fin.mark_evidence(w,j,gf_fin.ident_field(r,'evidenceId'));
 INSERT INTO gf_fin.financial_rule VALUES(w,j,gf_fin.ident_field(r,'ruleId'),a,sk,si,r,val,ef,vf,vu);
END $$;
-- Términos iniciales, antes de acreditar capital; apertura 10A y configuración son separadas.
CREATE FUNCTION gf_fin.configure_terms(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; pr gf_fin.project%ROWTYPE; x jsonb; v jsonb; au jsonb; ag gf_fin.agreement%ROWTYPE; a gf_fin.ident; t numeric; n integer; policy jsonb; initial_agreements jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','openerId','rate','agreements','needs','categories','relations','bases','rules','revisionPolicies','closingActors']);
 IF octet_length(p::text)>8388608 THEN RAISE EXCEPTION 'configuration_bytes';END IF;
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');PERFORM gf_fin.require_grant(w,'Configure',gf_fin.ident_field(p,'openerId'));
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR pr.terms_ready OR pr.head<>0 OR pr.attestation_count<>0 OR pr.phase<>'Open' THEN RAISE EXCEPTION 'configuration_state'; END IF;t:=pr.last_at;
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
 SELECT jsonb_agg(jsonb_build_object('agreementId',z.agreement_id,'funderId',z.funder_id,'version',z.version::text,'evidenceId',z.evidence_id,'validFrom',z.valid_from::text,'validUntil',z.valid_until::text,'totalLimit',z.total_limit::text) ORDER BY z.agreement_id) INTO initial_agreements FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j;
 INSERT INTO gf_fin.genesis_terms VALUES(w,j,p||jsonb_build_object('agreements',initial_agreements,'project',jsonb_build_object('profile',pr.profile,'currencyId',pr.currency_id,'unitId',pr.budget_unit_id,'assetId',pr.asset_id,'Q',pr.quantum::text,'validFrom',pr.valid_from::text,'validUntil',pr.valid_until::text,'at',pr.last_at::text)));
 UPDATE gf_fin.project z SET terms_ready=true WHERE z.workspace_id=w AND z.project_id=j;
 RETURN jsonb_build_object('status','Configured','head','0','externalTransfer',false);
END $$;
CREATE FUNCTION gf_fin.register_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident; a gf_fin.ident;e gf_fin.ident;c jsonb;pr gf_fin.project%ROWTYPE;vf gf_fin.u64;vu gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['actorId','evidenceId','validFrom','validUntil','command']);c:=p->'command';
 IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR octet_length(c::text)>65536 THEN RAISE EXCEPTION 'consent_command';END IF;
 w:=gf_fin.ident_field(c,'workspaceId');j:=gf_fin.ident_field(c,'projectId');a:=gf_fin.ident_field(p,'actorId');e:=gf_fin.ident_field(p,'evidenceId');vf:=gf_fin.num(p,'validFrom');vu:=gf_fin.num(p,'validUntil');
 PERFORM gf_fin.require_grant(w,'Consent',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR NOT pr.terms_ready OR pr.phase='Closed' OR pr.consent_count>=65536 OR pr.head<>gf_fin.num(c,'expectedHead') OR gf_fin.num(c,'at')<pr.last_at OR NOT(vf<=gf_fin.num(c,'at') AND gf_fin.num(c,'at')<vu) THEN RAISE EXCEPTION 'consent_window_head';END IF;
 PERFORM gf_fin.mark_evidence(w,j,e);
 INSERT INTO gf_fin.consent VALUES(w,j,e,a,session_user,c,vf,vu,NULL);
 UPDATE gf_fin.project z SET consent_count=pr.consent_count+1 WHERE z.workspace_id=w AND z.project_id=j;
 RETURN jsonb_build_object('status','Consented','evidenceId',e,'externalTransfer',false);
END $$;
CREATE FUNCTION gf_fin.consume_consents(w gf_fin.ident,j gf_fin.ident,p jsonb,ids jsonb,actors text[],t numeric,u numeric,h bigint) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE e jsonb; c gf_fin.consent%ROWTYPE; seen text[]:='{}';out jsonb:='[]';
BEGIN
 IF jsonb_typeof(ids) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'consents';END IF;
 IF actors IS NULL OR jsonb_array_length(ids)<>cardinality(actors) OR cardinality(actors)>512 THEN RAISE EXCEPTION 'consents';END IF;
 FOR e IN SELECT value FROM jsonb_array_elements(ids) ORDER BY value LOOP
  IF jsonb_typeof(e)<>'string' THEN RAISE EXCEPTION 'consent_id';END IF;
  SELECT * INTO c FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=(e#>>'{}')::gf_fin.ident;
  IF NOT FOUND OR c.used_at IS NOT NULL OR c.command<>p OR NOT(c.actor_id=ANY(actors)) OR c.actor_id=ANY(seen) OR NOT(c.valid_from<=t AND u<=c.valid_until) THEN RAISE EXCEPTION 'consent_binding';END IF;
  PERFORM 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=c.login_name AND g.capability='Consent' AND g.actor_id=c.actor_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'consent_revoked';END IF;
  seen:=array_append(seen,c.actor_id::text);out:=out||jsonb_build_array(jsonb_build_object('evidenceId',c.evidence_id,'actorId',c.actor_id,'login',c.login_name,'validFrom',c.valid_from::text,'validUntil',c.valid_until::text));
  UPDATE gf_fin.consent z SET used_at=h WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=c.evidence_id;
 END LOOP;
 RETURN out;
END $$;
CREATE FUNCTION gf_fin.maximum(w gf_fin.ident,j gf_fin.ident,a gf_fin.ident,sk text,si gf_fin.ident,absolute numeric,t numeric,u numeric) RETURNS numeric LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT least(absolute,coalesce(min(CASE WHEN r.valid_from<=t AND u<=r.valid_until THEN r.amount ELSE 0 END),absolute)) FROM gf_fin.financial_rule r WHERE r.workspace_id=w AND r.project_id=j AND r.agreement_id=a AND r.scope_kind=sk AND r.scope_id=si AND r.effect='AuthorizationMaximum'
$$;
CREATE FUNCTION gf_fin.settle_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE t numeric:=gf_fin.num(p,'at');u gf_fin.u64:=gf_fin.num(p,'validUntil');rt gf_fin.rate_current%ROWTYPE;c gf_fin.commitment%ROWTYPE;a gf_fin.agreement%ROWTYPE;n gf_fin.need%ROWTYPE;ct gf_fin.category_limit%ROWTYPE;nl gf_fin.need_limit%ROWTYPE;l jsonb;amt gf_fin.u64;b gf_fin.u256;rows jsonb:='[]';actors text[];ev jsonb;g record;cnt integer;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','validUntil','atomicity','orderId','rateVersion','rateEvidenceId','lines']);
 IF gf_fin.str(p,'atomicity')<>'Atomic' OR pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<u AND u<=pr.valid_until) THEN RAISE EXCEPTION 'settlement_window';END IF;
 PERFORM gf_fin.ident_field(p,'orderId');
 SELECT * INTO rt FROM gf_fin.rate_current z WHERE z.workspace_id=w AND z.project_id=j;
 IF NOT FOUND OR NOT gf_fin.window_ok(rt.body,t,u) OR gf_fin.num(p,'rateVersion')<>gf_fin.num(rt.body,'version') OR gf_fin.ident_field(p,'rateEvidenceId')<>gf_fin.ident_field(rt.body,'evidenceId') THEN RAISE EXCEPTION 'rate_binding';END IF;
 cnt:=jsonb_array_length(gf_fin.arr(p,'lines',16));IF cnt=0 OR pr.order_count>=4096 OR pr.line_count+cnt>65536 THEN RAISE EXCEPTION 'order_cardinality';END IF;
 IF EXISTS(SELECT 1 FROM gf_fin.transition z WHERE z.workspace_id=w AND z.project_id=j AND z.order_id=gf_fin.ident_field(p,'orderId')) THEN RAISE EXCEPTION 'order_replay';END IF;
 FOR l IN SELECT value FROM jsonb_array_elements(p->'lines') LOOP
  PERFORM gf_fin.fields(l,ARRAY['commitmentId','needId','recipientId','amount','recognizedQuanta','commitmentVersion','agreementVersion','agreementEvidenceId','valuationVersion','valuationEvidenceId','authorizationVersion','authorizationEvidenceId']);amt:=gf_fin.num(l,'amount');b:=gf_fin.num(l,'recognizedQuanta');
  SELECT * INTO c FROM gf_fin.commitment z WHERE z.workspace_id=w AND z.project_id=j AND z.commitment_id=gf_fin.ident_field(l,'commitmentId');
  IF NOT FOUND OR c.status<>'Live' OR NOT(c.valid_from<=t AND u<=c.valid_until) OR c.version<>gf_fin.num(l,'commitmentVersion') OR amt=0 OR b<>amt*rt.factor THEN RAISE EXCEPTION 'commitment_or_conversion';END IF;
  SELECT * INTO a FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=c.agreement_id;
  IF NOT FOUND OR NOT(a.valid_from<=t AND u<=a.valid_until) OR a.version<>gf_fin.num(l,'agreementVersion') OR a.evidence_id<>gf_fin.ident_field(l,'agreementEvidenceId') THEN RAISE EXCEPTION 'agreement_binding';END IF;
  SELECT * INTO n FROM gf_fin.need z WHERE z.workspace_id=w AND z.project_id=j AND z.need_id=gf_fin.ident_field(l,'needId');
  IF NOT FOUND OR n.recipient_id<>gf_fin.ident_field(l,'recipientId') OR NOT gf_fin.window_ok(n.valuation,t,u) OR NOT gf_fin.window_ok(n.authorization_body,t,u) OR n.authorization_body->'valuationVersion' IS DISTINCT FROM n.valuation->'version' OR n.authorization_body->'valuationEvidenceId' IS DISTINCT FROM n.valuation->'evidenceId' OR gf_fin.num(l,'valuationVersion')<>gf_fin.num(n.valuation,'version') OR gf_fin.ident_field(l,'valuationEvidenceId')<>gf_fin.ident_field(n.valuation,'evidenceId') OR gf_fin.num(l,'authorizationVersion')<>gf_fin.num(n.authorization_body,'version') OR gf_fin.ident_field(l,'authorizationEvidenceId')<>gf_fin.ident_field(n.authorization_body,'evidenceId') THEN RAISE EXCEPTION 'need_binding';END IF;
  SELECT * INTO nl FROM gf_fin.need_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a.agreement_id AND z.need_id=n.need_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ineligible';END IF;
  SELECT * INTO ct FROM gf_fin.category_limit z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a.agreement_id AND z.category_id=n.category_id;
  -- Sólo los ámbitos tocados, máximo 16 líneas. Se conservan datos históricos de la transición.
  rows:=rows||jsonb_build_array(l||jsonb_build_object('agreementId',a.agreement_id,'categoryId',n.category_id,'funderId',a.funder_id,'authorizationAuthorityId',n.authorization_authority,'beneficiaryId',n.beneficiary_id,'commitmentBefore',jsonb_build_object('remaining',c.remaining::text,'recognized',c.recognized::text,'validFrom',c.valid_from::text,'validUntil',c.valid_until::text),'agreementBefore',jsonb_build_object('limit',a.total_limit::text,'spent',a.spent::text,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text),'valuation',n.valuation,'authorization',n.authorization_body,'needPaidBefore',n.paid::text,'categoryBefore',jsonb_build_object('limit',ct.maximum::text,'spent',ct.spent::text),'relationBefore',jsonb_build_object('limit',nl.maximum::text,'spent',nl.spent::text)));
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
-- Política de revisión vigente: cada parte previamente registrada debe consentir.
CREATE FUNCTION gf_fin.revision_actors(w gf_fin.ident,j gf_fin.ident,a gf_fin.ident,t numeric) RETURNS text[] LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE actors text[]; n integer; valid integer;policy jsonb;BEGIN
 SELECT body INTO policy FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;IF NOT FOUND OR NOT gf_fin.window_ok(policy,t,t+1) THEN RAISE EXCEPTION 'revision_policy';END IF;
 SELECT array_agg(DISTINCT actor_id::text ORDER BY actor_id::text),count(*),count(*) FILTER(WHERE valid_from<=t AND t<valid_until) INTO actors,n,valid FROM gf_fin.revision_grant z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF n=0 OR n<>valid THEN RAISE EXCEPTION 'revision_policy';END IF;RETURN actors;
END $$;
CREATE FUNCTION gf_fin.revision_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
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
 ELSIF op='ReviseAgreement' THEN
  SELECT * INTO a FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target;
  IF NOT FOUND OR NOT(a.valid_from<=t AND t<a.valid_until) THEN RAISE EXCEPTION 'agreement_window';END IF;
  PERFORM gf_fin.fields(x,ARRAY['version','evidenceId','validFrom','validUntil','totalLimit','categories','relations']);PERFORM gf_fin.num(x,'totalLimit');
  -- No cambia identidad, categoría ni vigencia del acuerdo en este corte; conserva consumos.
  IF gf_fin.num(x,'validFrom')<>a.valid_from OR gf_fin.num(x,'validUntil')<>a.valid_until THEN RAISE EXCEPTION 'agreement_window_change';END IF;
  old:=jsonb_build_object('version',a.version::text,'evidenceId',a.evidence_id,'validFrom',a.valid_from::text,'validUntil',a.valid_until::text,'totalLimit',a.total_limit::text);
  actors:=gf_fin.revision_actors(w,j,target,t);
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
-- Fuera de la delegación de máximos, sólo los titulares directos pueden consentir.
CREATE FUNCTION gf_fin.direct_parties(w gf_fin.ident,j gf_fin.ident,a gf_fin.ident) RETURNS text[] LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT array_agg(id ORDER BY id) FROM (SELECT funder_id::text AS id FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a UNION SELECT party_id::text FROM gf_fin.revision_grant z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a) s
$$;
CREATE FUNCTION gf_fin.rule_revision_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE t numeric:=gf_fin.num(p,'at');x jsonb:=p->'after';r jsonb;b jsonb;old gf_fin.financial_rule%ROWTYPE;ag gf_fin.agreement%ROWTYPE;base gf_fin.rule_base%ROWTYPE;actors text[];ev jsonb;v gf_fin.u256;target gf_fin.ident;prior_base gf_fin.rule_base%ROWTYPE;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','targetId','after']);
 IF pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<pr.valid_until) THEN RAISE EXCEPTION 'revision_project';END IF;
 target:=gf_fin.ident_field(p,'targetId');PERFORM gf_fin.fields(x,ARRAY['rule','base']);r:=x->'rule';b:=x->'base';PERFORM gf_fin.fields(b,ARRAY['baseId','version','amount']);
 SELECT * INTO old FROM gf_fin.financial_rule z WHERE z.workspace_id=w AND z.project_id=j AND z.rule_id=target;IF NOT FOUND THEN RAISE EXCEPTION 'rule_missing';END IF;
 SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=old.agreement_id;
 IF NOT FOUND OR NOT(ag.valid_from<=t AND t<ag.valid_until) THEN RAISE EXCEPTION 'agreement_window';END IF;
 -- La revisión cambia fórmula/base/ventana; no cambia identidad, ámbito, efecto ni autoridad económica.
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['ruleId','agreementId','scopeKind','scopeId','effect','authorityId','baseId']) AS keys(k) WHERE r->k IS DISTINCT FROM old.body->k) OR gf_fin.num(r,'version')<>gf_fin.num(old.body,'version')+1 OR NOT gf_fin.window_ok(r,t,t+1) OR gf_fin.num(r,'validFrom')<>t OR gf_fin.num(r,'validUntil')>pr.valid_until OR r->'baseId' IS DISTINCT FROM b->'baseId' OR r->'baseVersion' IS DISTINCT FROM b->'version' THEN RAISE EXCEPTION 'rule_successor';END IF;
 SELECT * INTO prior_base FROM gf_fin.rule_base z WHERE z.workspace_id=w AND z.project_id=j AND z.base_id=gf_fin.ident_field(old.body,'baseId') AND z.version=gf_fin.num(old.body,'baseVersion');
 v:=gf_fin.num(b,'version');IF v<prior_base.version OR v>prior_base.version+1 THEN RAISE EXCEPTION 'base_successor';END IF;
 SELECT * INTO base FROM gf_fin.rule_base z WHERE z.workspace_id=w AND z.project_id=j AND z.base_id=gf_fin.ident_field(b,'baseId') AND z.version=v;
 IF FOUND THEN IF base.amount<>gf_fin.num(b,'amount') THEN RAISE EXCEPTION 'base_conflict';END IF;
 ELSE IF v<>prior_base.version+1 OR (SELECT count(*) FROM gf_fin.rule_base z WHERE z.workspace_id=w AND z.project_id=j)>=4096 THEN RAISE EXCEPTION 'base_capacity';END IF;
  INSERT INTO gf_fin.rule_base VALUES(w,j,gf_fin.ident_field(b,'baseId'),v,gf_fin.num(b,'amount'));END IF;
 actors:=gf_fin.direct_parties(w,j,old.agreement_id);ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,t+1,pr.head+1);
 DELETE FROM gf_fin.financial_rule z WHERE z.workspace_id=w AND z.project_id=j AND z.rule_id=target;
 PERFORM gf_fin.install_rule(w,j,r);
 RETURN jsonb_build_object('before',jsonb_build_object('rule',old.body,'base',jsonb_build_object('baseId',prior_base.base_id,'version',prior_base.version::text,'amount',prior_base.amount::text)),'after',x,'consents',ev);
END $$;
CREATE FUNCTION gf_fin.delegation_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE t numeric:=gf_fin.num(p,'at');x jsonb:=p->'after';old jsonb;a gf_fin.ident;ag gf_fin.agreement%ROWTYPE;actors text[];ev jsonb;g jsonb;parties text[]:='{}';old_parties text[];
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','targetId','after']);
 IF pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<pr.valid_until) THEN RAISE EXCEPTION 'revision_project';END IF;
 a:=gf_fin.ident_field(p,'targetId');PERFORM gf_fin.fields(x,ARRAY['agreementId','policyId','version','validFrom','validUntil','grants']);
 SELECT z.body INTO old FROM gf_fin.revision_policy z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF NOT FOUND OR x->'agreementId' IS DISTINCT FROM old->'agreementId' OR x->'policyId' IS DISTINCT FROM old->'policyId' OR gf_fin.num(x,'version')<>gf_fin.num(old,'version')+1 OR NOT gf_fin.window_ok(x,t,t+1) OR gf_fin.num(x,'validFrom')<>t OR gf_fin.num(x,'validUntil')>pr.valid_until THEN RAISE EXCEPTION 'policy_successor';END IF;
 SELECT * INTO ag FROM gf_fin.agreement z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 IF NOT FOUND OR NOT(ag.valid_from<=t AND t<ag.valid_until) THEN RAISE EXCEPTION 'agreement_window';END IF;
 SELECT array_agg(z.party_id::text ORDER BY z.party_id::text) INTO old_parties FROM gf_fin.revision_grant z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 FOR g IN SELECT value FROM jsonb_array_elements(gf_fin.arr(x,'grants',512)) LOOP
  PERFORM gf_fin.fields(g,ARRAY['partyId','actorId','grantId','action','validFrom','validUntil']);
  IF gf_fin.str(g,'action')<>'ReviseAgreementLimits' OR gf_fin.ident_field(g,'partyId')=ANY(parties) OR NOT(gf_fin.num(x,'validFrom')<=gf_fin.num(g,'validFrom') AND gf_fin.num(g,'validFrom')<gf_fin.num(g,'validUntil') AND gf_fin.num(g,'validUntil')<=gf_fin.num(x,'validUntil')) THEN RAISE EXCEPTION 'grant_change';END IF;
  parties:=array_append(parties,gf_fin.ident_field(g,'partyId')::text);PERFORM gf_fin.ident_field(g,'actorId');
 END LOOP;
 IF cardinality(parties)<>cardinality(old_parties) OR NOT(parties @> old_parties) THEN RAISE EXCEPTION 'party_change';END IF;
 -- Los delegados de máximos no pueden autoampliar sus facultades. Consentimiento de titulares directos.
 actors:=gf_fin.direct_parties(w,j,a);ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,t+1,pr.head+1);
 DELETE FROM gf_fin.revision_grant z WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 FOR g IN SELECT value FROM jsonb_array_elements(x->'grants') LOOP
  INSERT INTO gf_fin.revision_grant VALUES(w,j,a,gf_fin.ident_field(g,'partyId'),gf_fin.ident_field(g,'actorId'),gf_fin.ident_field(g,'grantId'),gf_fin.num(g,'validFrom'),gf_fin.num(g,'validUntil'));
 END LOOP;
 UPDATE gf_fin.revision_policy z SET body=x WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=a;
 RETURN jsonb_build_object('before',old,'after',x,'consents',ev);
END $$;

CREATE FUNCTION gf_fin.lifecycle_effects(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE op text:=gf_fin.str(p,'operation');t numeric:=gf_fin.num(p,'at');c gf_fin.commitment%ROWTYPE;actors text[]:='{}';ev jsonb;result jsonb;
BEGIN
 IF op='RetireCommitment' THEN
  PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','commitmentId']);
  SELECT * INTO c FROM gf_fin.commitment z WHERE z.workspace_id=w AND z.project_id=j AND z.commitment_id=gf_fin.ident_field(p,'commitmentId');
  IF NOT FOUND OR c.status<>'Live' OR pr.phase NOT IN ('Open','Closing') OR (pr.phase='Open' AND t<c.valid_until) THEN RAISE EXCEPTION 'retire_not_eligible';END IF;
  result:=jsonb_build_object('commitmentId',c.commitment_id,'refundOwnerId',c.refund_owner_id,'amount',c.remaining::text,'assetId',pr.asset_id,'beforeVersion',c.version::text,'afterVersion',(c.version+1)::text);
  UPDATE gf_fin.commitment z SET returned=c.returned+c.remaining,remaining=0,status='Retired',version=c.version+1 WHERE z.workspace_id=w AND z.project_id=j AND z.commitment_id=c.commitment_id;
 ELSE
  PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at']);
  IF op='BeginClosing' THEN
   IF pr.phase<>'Open' THEN RAISE EXCEPTION 'closing_phase';END IF;
   IF t<pr.valid_until THEN SELECT array_agg(actor_id::text ORDER BY actor_id::text) INTO actors FROM gf_fin.closing_authority z WHERE z.workspace_id=w AND z.project_id=j;IF actors IS NULL THEN RAISE EXCEPTION 'closing_authority';END IF;END IF;
   UPDATE gf_fin.project z SET phase='Closing' WHERE z.workspace_id=w AND z.project_id=j;result:=jsonb_build_object('phase','Closing');
  ELSIF op='FinishClosing' THEN
   IF pr.phase<>'Closing' OR EXISTS(SELECT 1 FROM gf_fin.commitment z WHERE z.workspace_id=w AND z.project_id=j AND (z.status<>'Retired' OR z.remaining<>0)) THEN RAISE EXCEPTION 'live_commitments';END IF;
   UPDATE gf_fin.project z SET phase='Closed' WHERE z.workspace_id=w AND z.project_id=j;result:=jsonb_build_object('phase','Closed');
  ELSE RAISE EXCEPTION 'lifecycle_operation';END IF;
 END IF;
 ev:=gf_fin.consume_consents(w,j,p,ids,actors,t,t+1,pr.head+1);
 RETURN result||jsonb_build_object('consents',ev);
END $$;
-- Una transacción SQL; ningún I/O externo bajo lock. La entrada es de un ejecutor de laboratorio confiable.
CREATE FUNCTION gf_fin.apply_transition(p jsonb,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident;req gf_fin.ident;op text;t gf_fin.u64;pr gf_fin.project%ROWTYPE;rc gf_fin.receipt%ROWTYPE;eff jsonb;result jsonb;bundle jsonb;ord gf_fin.ident;
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR octet_length(p::text)>65536 OR jsonb_typeof(ids) IS DISTINCT FROM 'array' OR jsonb_array_length(ids)>512 OR octet_length(ids::text)>70000 THEN RAISE EXCEPTION 'transition_shape';END IF;
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');req:=gf_fin.ident_field(p,'requestId');op:=gf_fin.str(p,'operation');t:=gf_fin.num(p,'at');
 PERFORM gf_fin.require_grant(w,'Execute',gf_fin.ident_field(p,'executorId'));
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR NOT pr.terms_ready THEN RAISE EXCEPTION 'terms_required';END IF;
 bundle:=jsonb_build_object('command',p,'consentIds',ids);
 SELECT * INTO rc FROM gf_fin.receipt z WHERE z.workspace_id=w AND z.project_id=j AND z.login_name=session_user AND z.request_id=req;
 IF FOUND THEN IF rc.command<>bundle THEN RAISE EXCEPTION 'idempotency_conflict';END IF;RETURN rc.result;END IF;
 IF pr.head<>gf_fin.num(p,'expectedHead') OR t<pr.last_at OR pr.phase='Closed' OR (pr.head>=20000 AND op NOT IN ('BeginClosing','RetireCommitment','FinishClosing')) THEN RAISE EXCEPTION 'head_time_phase';END IF;
 IF op='Settle' THEN ord:=gf_fin.ident_field(p,'orderId');eff:=gf_fin.settle_effects(w,j,p,pr,ids);
 ELSIF op IN ('ReviseRate','ReviseAgreement','ReviseValuation','ReviseAuthorization') THEN eff:=gf_fin.revision_effects(w,j,p,pr,ids);
 ELSIF op='ReviseRule' THEN eff:=gf_fin.rule_revision_effects(w,j,p,pr,ids);
 ELSIF op='ReviseDelegation' THEN eff:=gf_fin.delegation_effects(w,j,p,pr,ids);
 ELSE eff:=gf_fin.lifecycle_effects(w,j,p,pr,ids);END IF;
 UPDATE gf_fin.project z SET head=pr.head+1,last_at=t WHERE z.workspace_id=w AND z.project_id=j;
 INSERT INTO gf_fin.transition VALUES(w,j,pr.head+1,op,t,ord,p,eff->'consents',eff-'consents');
 result:=jsonb_build_object('status','Accounted','workspaceId',w,'projectId',j,'operation',op,'predecessor',pr.head::text,'successor',(pr.head+1)::text,'institutionalAccounting',true,'externalTransfer',false,'effects',eff);
 INSERT INTO gf_fin.receipt(workspace_id,project_id,login_name,request_id,command,result) VALUES(w,j,session_user,req,bundle,result);
 RETURN result;
END $$;
CREATE FUNCTION gf_fin.read_terms(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=session_user AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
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
CREATE FUNCTION gf_fin.read_genesis(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=session_user AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 SELECT z.body INTO result FROM gf_fin.genesis_terms z WHERE z.workspace_id=w AND z.project_id=j;RETURN result;
END $$;
CREATE FUNCTION gf_fin.read_transition(w gf_fin.ident,j gf_fin.ident,h bigint) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=session_user AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 SELECT jsonb_build_object('successor',z.successor::text,'command',z.command,'evidence',z.evidence,'effects',z.effects) INTO result FROM gf_fin.transition z WHERE z.workspace_id=w AND z.project_id=j AND z.successor=h;RETURN result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
GRANT USAGE ON SCHEMA gf_fin TO gf_fin_consenter;
GRANT EXECUTE ON FUNCTION gf_fin.configure_terms(jsonb) TO gf_fin_config;
GRANT EXECUTE ON FUNCTION gf_fin.register_consent(jsonb) TO gf_fin_consenter;
GRANT EXECUTE ON FUNCTION gf_fin.apply_transition(jsonb,jsonb) TO gf_fin_writer;
GRANT EXECUTE ON FUNCTION gf_fin.read_genesis(gf_fin.ident,gf_fin.ident),gf_fin.read_terms(gf_fin.ident,gf_fin.ident),gf_fin.read_transition(gf_fin.ident,gf_fin.ident,bigint) TO gf_fin_reader;
COMMIT;
