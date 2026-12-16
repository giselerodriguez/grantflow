-- CORE-12A: consentimiento de liquidación independiente de cambios ajenos.
-- Migración aditiva; no cambia el perfil histórico ni el significado de head.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
ALTER TABLE gf_fin.consent ADD COLUMN settlement_binding bytea CHECK(settlement_binding IS NULL OR octet_length(settlement_binding)=32);
-- Sello interno del SP, no credencial, no hash aportado por un cliente.
-- Captura los términos antes de los efectos y sin saldos ni acumulados.
-- El resto del comando (incluyendo versiones, ventana, actor ejecutor e IDs)
-- se compara exactamente al consumir el consentimiento.
CREATE FUNCTION gf_fin.settlement_binding(w gf_fin.ident,j gf_fin.ident,p jsonb,pr gf_fin.project) RETURNS bytea LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE terms jsonb; rules jsonb; rate jsonb; n integer; touched text[];
BEGIN
 IF pr.profile<>'dual-adaptive/v2' OR pr.workspace_id<>w OR pr.project_id<>j OR p->>'operation'<>'Settle' THEN RAISE EXCEPTION 'settlement_binding_scope'; END IF;
 n:=jsonb_array_length(gf_fin.arr(p,'lines',16));
 IF n=0 THEN RAISE EXCEPTION 'settlement_binding_lines'; END IF;
 SELECT jsonb_agg(jsonb_build_object('commitment',to_jsonb(c)-ARRAY['disbursed','returned','remaining','recognized'],
    'agreement',to_jsonb(a)-'spent','need',to_jsonb(ne)-'paid',
    'category',to_jsonb(ct)-'spent','relation',to_jsonb(nl)-'spent') ORDER BY l.ord),
    array_agg(DISTINCT a.agreement_id::text ORDER BY a.agreement_id::text)
 INTO terms,touched
 FROM jsonb_array_elements(p->'lines') WITH ORDINALITY l(body,ord)
 JOIN gf_fin.commitment c ON c.workspace_id=w AND c.project_id=j AND c.commitment_id=gf_fin.ident_field(l.body,'commitmentId')
 JOIN gf_fin.agreement a ON a.workspace_id=w AND a.project_id=j AND a.agreement_id=c.agreement_id
 JOIN gf_fin.need ne ON ne.workspace_id=w AND ne.project_id=j AND ne.need_id=gf_fin.ident_field(l.body,'needId')
 JOIN gf_fin.category_limit ct ON ct.workspace_id=w AND ct.project_id=j AND ct.agreement_id=a.agreement_id AND ct.category_id=ne.category_id
 JOIN gf_fin.need_limit nl ON nl.workspace_id=w AND nl.project_id=j AND nl.agreement_id=a.agreement_id AND nl.need_id=ne.need_id;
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
CREATE OR REPLACE FUNCTION gf_fin.register_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident; a gf_fin.ident;e gf_fin.ident;c jsonb;pr gf_fin.project%ROWTYPE;vf gf_fin.u64;vu gf_fin.u64; accepted gf_fin.u64; binding bytea;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['actorId','evidenceId','validFrom','validUntil','command']);c:=p->'command';
 IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR octet_length(c::text)>65536 THEN RAISE EXCEPTION 'consent_command';END IF;
 w:=gf_fin.ident_field(c,'workspaceId');j:=gf_fin.ident_field(c,'projectId');a:=gf_fin.ident_field(p,'actorId');e:=gf_fin.ident_field(p,'evidenceId');vf:=gf_fin.num(p,'validFrom');vu:=gf_fin.num(p,'validUntil');
 PERFORM gf_fin.require_grant(w,'Consent',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR NOT pr.terms_ready OR pr.phase='Closed' OR pr.consent_count>=65536 OR pr.head<>gf_fin.num(c,'expectedHead') OR gf_fin.num(c,'at')<pr.last_at OR NOT(vf<=gf_fin.num(c,'at') AND gf_fin.num(c,'at')<vu) THEN RAISE EXCEPTION 'consent_window_head';END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 IF gf_fin.is_runtime() THEN accepted:=gf_fin.now_ms();IF accepted>=vu OR gf_fin.num(c,'at')<accepted-60000 OR gf_fin.num(c,'at')>accepted+86400000 THEN RAISE EXCEPTION 'server_consent_window';END IF;END IF;
 -- Sólo consentimientos nuevos de liquidación del perfil sucesor.
 IF pr.profile='dual-adaptive/v2' AND c->>'operation'='Settle' THEN
  binding:=gf_fin.settlement_binding(w,j,c,pr);
 END IF;
 PERFORM gf_fin.mark_evidence(w,j,e);
 INSERT INTO gf_fin.consent(workspace_id,project_id,evidence_id,actor_id,login_name,command,valid_from,valid_until,used_at,settlement_binding) VALUES(w,j,e,a,gf_fin.caller(w),c,vf,vu,NULL,binding);
 UPDATE gf_fin.project z SET consent_count=pr.consent_count+1 WHERE z.workspace_id=w AND z.project_id=j;
 RETURN jsonb_build_object('status','Consented','evidenceId',e,'externalTransfer',false);
END $$;

CREATE OR REPLACE FUNCTION gf_fin.consume_consents(w gf_fin.ident,j gf_fin.ident,p jsonb,ids jsonb,actors text[],t numeric,u numeric,h bigint) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE e jsonb; c gf_fin.consent%ROWTYPE; seen text[]:='{}';out jsonb:='[]'; pr gf_fin.project%ROWTYPE; binding bytea; bound boolean:=false;
BEGIN
 IF gf_fin.is_runtime() THEN
  -- Valor instalado sólo por apply_transition después del lock y del control del reloj.
  u:=greatest(u,nullif(current_setting('gf.fin_accepted_at',true),'')::numeric+1);
 END IF;
 IF jsonb_typeof(ids) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'consents';END IF;
 IF actors IS NULL OR jsonb_array_length(ids)<>cardinality(actors) OR cardinality(actors)>512 THEN RAISE EXCEPTION 'consents';END IF;
 -- El lock del proyecto ya fue tomado por apply_transition. Una sola
 -- observación por orden, nunca una lectura de términos por firmante.
 IF p->>'operation'='Settle' THEN
  SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j;
  IF pr.profile='dual-adaptive/v2' THEN binding:=gf_fin.settlement_binding(w,j,p,pr); END IF;
 END IF;
 FOR e IN SELECT value FROM jsonb_array_elements(ids) ORDER BY value LOOP
  IF jsonb_typeof(e)<>'string' THEN RAISE EXCEPTION 'consent_id';END IF;
  SELECT * INTO c FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=(e#>>'{}')::gf_fin.ident;
  IF NOT FOUND OR (gf_fin.is_runtime() AND floor(extract(epoch FROM c.recorded_at)*1000)>nullif(current_setting('gf.fin_accepted_at',true),'')::numeric) OR c.used_at IS NOT NULL OR NOT(c.actor_id=ANY(actors)) OR c.actor_id=ANY(seen) OR NOT(c.valid_from<=t AND u<=c.valid_until) THEN RAISE EXCEPTION 'consent_binding';END IF;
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
  UPDATE gf_fin.consent z SET used_at=h WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=c.evidence_id;
 END LOOP;
 RETURN out;
END $$;
REVOKE ALL ON FUNCTION gf_fin.settlement_binding(gf_fin.ident,gf_fin.ident,jsonb,gf_fin.project) FROM PUBLIC;
COMMIT;
