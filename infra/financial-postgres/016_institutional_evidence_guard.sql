-- CORE-12B.1: endurecimiento institucional, sin cambio del perfil económico.
-- Instalar fuera de servicio. Las evidencias Server pendientes anteriores no
-- acreditan generación de grant: deben cancelarse/expirar y emitirse de nuevo.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE SEQUENCE gf_fin.scope_grant_epoch AS bigint NO CYCLE;
REVOKE ALL ON SEQUENCE gf_fin.scope_grant_epoch FROM PUBLIC;
ALTER TABLE gf_fin.scope_grant ADD COLUMN grant_epoch bigint NOT NULL DEFAULT nextval('gf_fin.scope_grant_epoch'::regclass);
ALTER TABLE gf_fin.scope_grant ALTER COLUMN grant_epoch DROP DEFAULT;
ALTER TABLE gf_fin.scope_grant DROP CONSTRAINT scope_grant_capability_check;
ALTER TABLE gf_fin.scope_grant ADD CONSTRAINT scope_grant_capability_check CHECK(capability IN ('Configure','Accredit','Write','Read','Consent','Execute','OwnReceipt'));
ALTER TABLE gf_fin.scope_grant ADD CONSTRAINT own_receipt_scope CHECK(capability<>'OwnReceipt' OR actor_id='workspace');
CREATE FUNCTION gf_fin.assign_grant_epoch() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 -- Una nueva fila o cualquier UPDATE administrativo constituye otro otorgamiento.
 NEW.grant_epoch:=nextval('gf_fin.scope_grant_epoch'::regclass);
 RETURN NEW;
END $$;
CREATE TRIGGER scope_grant_epoch BEFORE INSERT OR UPDATE ON gf_fin.scope_grant FOR EACH ROW EXECUTE FUNCTION gf_fin.assign_grant_epoch();
ALTER TABLE gf_fin.consent ADD COLUMN institutional_grant_epoch bigint;
-- Se mantienen los dos cuerpos de 015 salvo captura y comprobación de generación.
-- Sin SELECT adicional por evidencia, ni cambio de bindings/efectos económicos.
CREATE OR REPLACE FUNCTION gf_fin.register_consent_internal_009(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident; a gf_fin.ident;e gf_fin.ident;c jsonb;pr gf_fin.project%ROWTYPE;vf gf_fin.u64;vu gf_fin.u64; accepted gf_fin.u64; binding bytea; slot text; replaced integer; grant_epoch_at_issue bigint;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['actorId','evidenceId','validFrom','validUntil','command']);c:=p->'command';
 IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR octet_length(c::text)>65536 THEN RAISE EXCEPTION 'consent_command';END IF;
 w:=gf_fin.ident_field(c,'workspaceId');j:=gf_fin.ident_field(c,'projectId');a:=gf_fin.ident_field(p,'actorId');e:=gf_fin.ident_field(p,'evidenceId');vf:=gf_fin.num(p,'validFrom');vu:=gf_fin.num(p,'validUntil');
 -- Capturar la generación en el mismo lookup y lock que autorizaban el registro.
 SELECT g.grant_epoch INTO grant_epoch_at_issue FROM gf_fin.scope_grant g
 WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Consent' AND g.actor_id=a FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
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
 INSERT INTO gf_fin.consent(workspace_id,project_id,evidence_id,actor_id,login_name,command,valid_from,valid_until,used_at,settlement_binding,protected_slot,institutional_grant_epoch) VALUES(w,j,e,a,gf_fin.caller(w),c,vf,vu,NULL,binding,slot,CASE WHEN gf_fin.is_runtime() THEN grant_epoch_at_issue ELSE NULL END);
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
  PERFORM 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=c.login_name AND g.capability='Consent' AND g.actor_id=c.actor_id
   AND (NOT gf_fin.is_runtime() OR g.grant_epoch=c.institutional_grant_epoch) FOR SHARE;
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

CREATE OR REPLACE FUNCTION gf_fin.read_receipt(w gf_fin.ident,j gf_fin.ident,r gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text:=gf_fin.caller(w); result jsonb;
BEGIN
 -- La autorización precede incluso al lookup de proyecto. No se concede por
 -- ser escritor ni por haber creado un recibo en el pasado. Logical histórico intacto.
 IF gf_fin.is_runtime() AND NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=actor AND g.capability='OwnReceipt' AND g.actor_id='workspace') THEN
  RAISE EXCEPTION 'authority' USING ERRCODE='42501';
 END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT z.result INTO result FROM gf_fin.receipt z WHERE z.workspace_id=w AND z.project_id=j AND z.login_name=actor AND z.request_id=r;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION gf_fin.assign_grant_epoch() FROM PUBLIC;
COMMIT;
