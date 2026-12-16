-- CORE-12A: cotas independientes y admisión protegida de revocación/cierre.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
-- Los 65.536 pendientes ordinarios conservan su cota. La capacidad protegida
-- se deriva de 512 acuerdos * 512 titulares + 3*512 necesidades + 512 reglas
-- + una cotización + 512 autoridades de cierre. No es una cota económica.
ALTER TABLE gf_fin.project DROP CONSTRAINT project_pending_consent_count_check;
ALTER TABLE gf_fin.project ADD COLUMN protected_pending_count integer NOT NULL DEFAULT 0,
 ADD CHECK(protected_pending_count BETWEEN 0 AND 264705),
 ADD CHECK(pending_consent_count>=protected_pending_count AND pending_consent_count-protected_pending_count BETWEEN 0 AND 65536);
ALTER TABLE gf_fin.consent ADD COLUMN protected_slot text;
CREATE UNIQUE INDEX consent_protected_pending ON gf_fin.consent(workspace_id,project_id,protected_slot)
 WHERE protected_slot IS NOT NULL AND used_at IS NULL AND retired_reason IS NULL;
-- Reclasificar únicamente contadores derivados, no modificar evidencias ni recibos.
WITH v AS (SELECT workspace_id,project_id,count(*) AS n FROM gf_fin.transition WHERE operation='RevokeDelegation' GROUP BY 1,2),
 c AS (SELECT workspace_id,project_id,count(*) AS n FROM gf_fin.consent WHERE used_at IS NOT NULL AND command->>'operation'='RevokeDelegation' GROUP BY 1,2)
UPDATE gf_fin.project p SET revision_count=p.revision_count-v.n,revision_consent_count=p.revision_consent_count-coalesce(c.n,0)
 FROM v LEFT JOIN c USING(workspace_id,project_id) WHERE p.workspace_id=v.workspace_id AND p.project_id=v.project_id AND p.profile='dual-adaptive/v2';
CREATE OR REPLACE FUNCTION gf_fin.consent_class(op text) RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog,pg_temp AS $$
 SELECT CASE WHEN op='Settle' THEN 'Settlement' WHEN op IN ('ReviseAgreement','ReviseValuation','ReviseAuthorization','ReviseAgreementDirect','ReviseEligibility','ReviseEligibilityDelegated','ReviseEligibilityStatus','ReviseEligibilityStatusDelegated','ReviseRule','ReviseDelegation','ReviseAuthorityMandate') THEN 'Revision' WHEN op='ReviseRate' THEN 'Rate' WHEN op IN ('BeginClosing','RetireCommitment','FinishClosing','RevokeAuthorityMandate','RevokeDelegation') THEN 'Lifecycle' ELSE 'Unknown' END
$$;
-- No autoriza la ejecución: comprueba que sólo un titular vigente pueda ocupar
-- una plaza protegida. Todas las condiciones se vuelven a verificar al consumir.
CREATE FUNCTION gf_fin.protected_consent_slot(w gf_fin.ident,j gf_fin.ident,a gf_fin.ident,c jsonb,pr gf_fin.project) RETURNS text
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE op text:=c->>'operation';x jsonb:=c->'after';target gf_fin.ident;f text;old jsonb;m gf_fin.authority_mandate%ROWTYPE;t numeric:=gf_fin.num(c,'at');removed text[];
BEGIN
 IF pr.profile<>'dual-adaptive/v2' OR op IS NULL OR op NOT IN ('RevokeAuthorityMandate','RevokeDelegation','BeginClosing') THEN RETURN NULL;END IF;
 IF pr.phase<>'Open' OR NOT(pr.valid_from<=t AND t<pr.valid_until) THEN RETURN NULL;END IF;
 IF op='BeginClosing' THEN
  PERFORM gf_fin.fields(c,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at']);
  IF NOT EXISTS(SELECT 1 FROM gf_fin.closing_authority z WHERE z.workspace_id=w AND z.project_id=j AND z.actor_id=a) THEN RETURN NULL;END IF;
  RETURN jsonb_build_array(op,a)::text;
 END IF;
 PERFORM gf_fin.fields(c,ARRAY['workspaceId','projectId','requestId','executorId','operation','expectedHead','at','targetId','after']);
 target:=gf_fin.ident_field(c,'targetId');
 IF op='RevokeAuthorityMandate' THEN
  PERFORM gf_fin.fields(x,ARRAY['faculty','holderId','representativeId','version','evidenceId','validFrom','validUntil']);f:=gf_fin.str(x,'faculty');
  SELECT * INTO m FROM gf_fin.authority_mandate z WHERE z.workspace_id=w AND z.project_id=j AND z.faculty=f AND z.target_id=target;
  IF NOT FOUND OR m.representative_id IS NULL OR m.holder_id<>a OR gf_fin.ident_field(x,'holderId')<>a OR x->'representativeId' IS DISTINCT FROM 'null'::jsonb OR gf_fin.num(x,'version')<>m.version+1 OR gf_fin.num(x,'validFrom')<>t OR gf_fin.num(x,'validUntil')<>pr.valid_until THEN RETURN NULL;END IF;
  PERFORM gf_fin.ident_field(x,'evidenceId');
  RETURN jsonb_build_array(op,f,target,a)::text;
 END IF;
 PERFORM gf_fin.fields(x,ARRAY['agreementId','policyId','version','validFrom','validUntil','requiredParties','grants']);
 SELECT z.body INTO old FROM gf_fin.revision_policy z JOIN gf_fin.agreement g USING(workspace_id,project_id,agreement_id)
 WHERE z.workspace_id=w AND z.project_id=j AND z.agreement_id=target AND g.valid_from<=t AND t<g.valid_until;
 IF old IS NULL THEN RETURN NULL;END IF;
 -- Normalizar los titulares históricos, sin cambiar la identidad económica.
 IF (old-ARRAY['version','grants','requiredParties']) IS DISTINCT FROM (x-ARRAY['version','grants','requiredParties']) OR gf_fin.num(x,'version')<>gf_fin.num(old,'version')+1 THEN RETURN NULL;END IF;
 PERFORM gf_fin.arr(x,'requiredParties',512);
 IF (SELECT array_agg(z ORDER BY z COLLATE "C") FROM jsonb_array_elements_text(x->'requiredParties') k(z)) IS DISTINCT FROM gf_fin.direct_parties(w,j,target) THEN RETURN NULL;END IF;
 PERFORM gf_fin.arr(x,'grants',512);
 IF EXISTS(SELECT value FROM jsonb_array_elements(x->'grants') EXCEPT ALL SELECT value FROM jsonb_array_elements(old->'grants')) THEN RETURN NULL;END IF;
 SELECT array_agg(DISTINCT z.v->>'partyId') INTO removed FROM (SELECT value AS v FROM jsonb_array_elements(old->'grants') EXCEPT ALL SELECT value FROM jsonb_array_elements(x->'grants')) z;
 IF removed IS DISTINCT FROM ARRAY[a::text] THEN RETURN NULL;END IF;
 RETURN jsonb_build_array(op,target,a)::text;
END $$;
CREATE OR REPLACE FUNCTION gf_fin.register_consent_internal_009(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident; a gf_fin.ident;e gf_fin.ident;c jsonb;pr gf_fin.project%ROWTYPE;vf gf_fin.u64;vu gf_fin.u64; accepted gf_fin.u64; binding bytea; slot text; replaced integer;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['actorId','evidenceId','validFrom','validUntil','command']);c:=p->'command';
 IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR octet_length(c::text)>65536 THEN RAISE EXCEPTION 'consent_command';END IF;
 w:=gf_fin.ident_field(c,'workspaceId');j:=gf_fin.ident_field(c,'projectId');a:=gf_fin.ident_field(p,'actorId');e:=gf_fin.ident_field(p,'evidenceId');vf:=gf_fin.num(p,'validFrom');vu:=gf_fin.num(p,'validUntil');
 PERFORM gf_fin.require_grant(w,'Consent',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR NOT pr.terms_ready OR pr.phase='Closed' OR pr.head<>gf_fin.num(c,'expectedHead') OR gf_fin.num(c,'at')<pr.last_at OR NOT(vf<=gf_fin.num(c,'at') AND gf_fin.num(c,'at')<vu) THEN RAISE EXCEPTION 'consent_window_head';END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 IF gf_fin.is_runtime() THEN accepted:=gf_fin.now_ms();IF accepted>=vu OR gf_fin.num(c,'at')<accepted-60000 OR gf_fin.num(c,'at')>accepted+86400000 THEN RAISE EXCEPTION 'server_consent_window';END IF;END IF;
 slot:=gf_fin.protected_consent_slot(w,j,a,c,pr);
 IF slot IS NULL AND (CASE WHEN pr.profile='dual-adaptive/v2' THEN pr.pending_consent_count-pr.protected_pending_count ELSE pr.consent_count END)>=65536 THEN RAISE EXCEPTION 'consent_window_head';END IF;
 IF slot IS NOT NULL THEN
  -- El mismo titular puede sustituir su plaza, nunca la de otro titular.
  UPDATE gf_fin.consent z SET retired_reason='Cancelled',retired_at=greatest(coalesce(accepted,pr.last_at),pr.last_at) WHERE z.workspace_id=w AND z.project_id=j AND z.protected_slot=slot AND z.used_at IS NULL AND z.retired_reason IS NULL;
  GET DIAGNOSTICS replaced=ROW_COUNT;
  pr.pending_consent_count:=pr.pending_consent_count-replaced;pr.protected_pending_count:=pr.protected_pending_count-replaced;
 END IF;
 -- Sólo consentimientos nuevos de liquidación del perfil sucesor.
 IF pr.profile='dual-adaptive/v2' AND c->>'operation'='Settle' THEN
  binding:=gf_fin.settlement_binding(w,j,c,pr);
 END IF;
 PERFORM gf_fin.mark_evidence(w,j,e);
 INSERT INTO gf_fin.consent(workspace_id,project_id,evidence_id,actor_id,login_name,command,valid_from,valid_until,used_at,settlement_binding,protected_slot) VALUES(w,j,e,a,gf_fin.caller(w),c,vf,vu,NULL,binding,slot);
 IF pr.profile='dual-adaptive/v2' THEN
  UPDATE gf_fin.project z SET pending_consent_count=pr.pending_consent_count+1,protected_pending_count=pr.protected_pending_count+CASE WHEN slot IS NOT NULL THEN 1 ELSE 0 END WHERE z.workspace_id=w AND z.project_id=j;
 ELSE
  UPDATE gf_fin.project z SET consent_count=pr.consent_count+1 WHERE z.workspace_id=w AND z.project_id=j;
 END IF;
 RETURN jsonb_build_object('status','Consented','evidenceId',e,'externalTransfer',false);
END $$;

CREATE OR REPLACE FUNCTION gf_fin.consume_consents(w gf_fin.ident,j gf_fin.ident,p jsonb,ids jsonb,actors text[],t numeric,u numeric,h bigint) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE e jsonb; c gf_fin.consent%ROWTYPE; seen text[]:='{}';out jsonb:='[]'; pr gf_fin.project%ROWTYPE; binding bytea; bound boolean:=false; n integer; family text; mandates jsonb; actor_mandates jsonb; by_actor jsonb; protected_n integer:=0;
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
  IF c.protected_slot IS NOT NULL THEN protected_n:=protected_n+1;END IF;
  UPDATE gf_fin.consent z SET used_at=h WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=c.evidence_id;
 END LOOP;
 IF pr.profile='dual-adaptive/v2' AND (n>0 OR family IN ('Revision','Rate')) THEN
  -- Bajo el mismo lock; si cualquier efecto posterior falla, todo revierte.
  UPDATE gf_fin.project z SET pending_consent_count=z.pending_consent_count-n,protected_pending_count=z.protected_pending_count-protected_n,
   settlement_consent_count=z.settlement_consent_count+CASE WHEN family='Settlement' THEN n ELSE 0 END,
   revision_consent_count=z.revision_consent_count+CASE WHEN family='Revision' THEN n ELSE 0 END,
   revision_count=z.revision_count+CASE WHEN family='Revision' THEN 1 ELSE 0 END,
   rate_revision_count=z.rate_revision_count+CASE WHEN family='Rate' THEN 1 ELSE 0 END
  WHERE z.workspace_id=w AND z.project_id=j;
 END IF;
 RETURN out;
END $$;

CREATE OR REPLACE FUNCTION gf_fin.cancel_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident;a gf_fin.ident;e gf_fin.ident;pr gf_fin.project%ROWTYPE;c gf_fin.consent%ROWTYPE;cutoff gf_fin.u64;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','actorId','evidenceId']);
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');a:=gf_fin.ident_field(p,'actorId');e:=gf_fin.ident_field(p,'evidenceId');
 PERFORM gf_fin.require_grant(w,'Consent',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR pr.profile<>'dual-adaptive/v2' THEN RAISE EXCEPTION 'consent_project'; END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 SELECT * INTO c FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=e;
 IF NOT FOUND OR c.actor_id<>a OR c.login_name<>gf_fin.caller(w) THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501'; END IF;
 IF c.used_at IS NOT NULL THEN RAISE EXCEPTION 'consent_consumed'; END IF;
 IF c.retired_reason IS NULL THEN
  cutoff:=CASE WHEN gf_fin.is_runtime() THEN greatest(pr.last_at,gf_fin.now_ms()) ELSE pr.last_at END;
  UPDATE gf_fin.consent z SET retired_reason='Cancelled',retired_at=cutoff WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=e;
  UPDATE gf_fin.project z SET pending_consent_count=z.pending_consent_count-1,protected_pending_count=z.protected_pending_count-CASE WHEN c.protected_slot IS NULL THEN 0 ELSE 1 END WHERE z.workspace_id=w AND z.project_id=j;
 END IF;
 RETURN jsonb_build_object('status',coalesce(c.retired_reason,'Cancelled'),'evidenceId',e,'externalTransfer',false);
END $$;

CREATE OR REPLACE FUNCTION gf_fin.expire_consents(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident;a gf_fin.ident;pr gf_fin.project%ROWTYPE;cutoff gf_fin.u64;n integer; protected_n integer;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','executorId']);
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');a:=gf_fin.ident_field(p,'executorId');
 PERFORM gf_fin.require_grant(w,'Execute',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR pr.profile<>'dual-adaptive/v2' THEN RAISE EXCEPTION 'consent_project'; END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 cutoff:=CASE WHEN gf_fin.is_runtime() THEN greatest(pr.last_at,gf_fin.now_ms()) ELSE pr.last_at END;
 WITH batch AS (SELECT z.evidence_id FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.used_at IS NULL AND z.retired_reason IS NULL AND z.valid_until<=cutoff ORDER BY z.valid_until,z.evidence_id LIMIT 256)
, retired AS (UPDATE gf_fin.consent z SET retired_reason='Expired',retired_at=cutoff FROM batch b WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=b.evidence_id RETURNING z.protected_slot)
 SELECT count(*),count(protected_slot) INTO n,protected_n FROM retired;
 UPDATE gf_fin.project z SET pending_consent_count=z.pending_consent_count-n,protected_pending_count=z.protected_pending_count-protected_n WHERE z.workspace_id=w AND z.project_id=j AND n>0;
 RETURN jsonb_build_object('status','ExpiredBatch','expired',n,'pending',pr.pending_consent_count-n,'externalTransfer',false);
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
 IF pr.head<>gf_fin.num(p,'expectedHead') OR t<pr.last_at OR pr.phase='Closed' OR (pr.profile='dual-adaptive/v1' AND pr.head>=20000 AND op NOT IN ('BeginClosing','RetireCommitment','FinishClosing')) THEN RAISE EXCEPTION 'head_time_phase';END IF;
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
 IF (SELECT coalesce(sum(jsonb_array_length(gf_fin.arr(z.value,'grants',512))),0) FROM jsonb_array_elements(gf_fin.arr(p,'revisionPolicies',512)) z)>(CASE WHEN pr.profile='dual-adaptive/v2' THEN 8192 ELSE 512 END) THEN RAISE EXCEPTION 'grant_cardinality';END IF;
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
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
COMMIT;
