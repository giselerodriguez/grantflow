-- CORE-12A: configuración inicial del perfil sucesor, conserva v1 y permisos 004.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE OR REPLACE FUNCTION gf_fin.configure_terms(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident; j gf_fin.ident; pr gf_fin.project%ROWTYPE; x jsonb; v jsonb; au jsonb; ag gf_fin.agreement%ROWTYPE; a gf_fin.ident; t numeric; n integer; policy jsonb; initial_agreements jsonb; accepted gf_fin.u64; parties text[]; pol gf_fin.ident; vf gf_fin.u64; vu gf_fin.u64;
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
COMMIT;
