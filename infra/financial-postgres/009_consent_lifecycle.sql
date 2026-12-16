-- CORE-12A: separar capacidad operativa de consentimiento de historia aplicada.
-- Sólo v2. Se conservan filas, IDs y semántica de v1; no cambia head financiero.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
ALTER TABLE gf_fin.project
 ADD COLUMN pending_consent_count integer NOT NULL DEFAULT 0 CHECK(pending_consent_count BETWEEN 0 AND 65536),
 ADD COLUMN settlement_consent_count integer NOT NULL DEFAULT 0 CHECK(settlement_consent_count BETWEEN 0 AND 65536),
 ADD COLUMN revision_consent_count integer NOT NULL DEFAULT 0 CHECK(revision_consent_count BETWEEN 0 AND 65536),
 ADD COLUMN revision_count integer NOT NULL DEFAULT 0 CHECK(revision_count BETWEEN 0 AND 4096),
 ADD COLUMN rate_revision_count integer NOT NULL DEFAULT 0 CHECK(rate_revision_count BETWEEN 0 AND 4095);
ALTER TABLE gf_fin.consent ADD COLUMN retired_reason text CHECK(retired_reason IN ('Cancelled','Expired')),
 ADD COLUMN retired_at gf_fin.u64,
 ADD CHECK ((retired_reason IS NULL)=(retired_at IS NULL) AND (retired_reason IS NULL OR used_at IS NULL));
CREATE INDEX consent_pending_expiration ON gf_fin.consent(workspace_id,project_id,valid_until,evidence_id) WHERE used_at IS NULL AND retired_reason IS NULL;
-- Clasificar sólo operaciones aplicadas; cotización y cierre tienen su propio
-- dominio (no gastan cupos de revisiones de términos ni liquidación de Reference).
CREATE FUNCTION gf_fin.consent_class(op text) RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog,pg_temp AS $$
 SELECT CASE WHEN op='Settle' THEN 'Settlement' WHEN op IN ('ReviseAgreement','ReviseValuation','ReviseAuthorization','ReviseAgreementDirect','ReviseEligibility','ReviseEligibilityDelegated','ReviseEligibilityStatus','ReviseEligibilityStatusDelegated','ReviseRule','ReviseDelegation','RevokeDelegation') THEN 'Revision' WHEN op='ReviseRate' THEN 'Rate' WHEN op IN ('BeginClosing','RetireCommitment','FinishClosing') THEN 'Lifecycle' ELSE 'Unknown' END
$$;
-- Instalación fuera de servicio: reconstrucción única desde registros existentes.
-- Fallar si la historia no concilia; nunca reducir un contador para migrar.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM gf_fin.consent c JOIN gf_fin.project p USING(workspace_id,project_id)
 LEFT JOIN gf_fin.transition t ON t.workspace_id=c.workspace_id AND t.project_id=c.project_id AND t.successor=c.used_at
 WHERE p.profile='dual-adaptive/v2' AND c.used_at IS NOT NULL AND (t.successor IS NULL OR t.operation IS DISTINCT FROM c.command->>'operation' OR gf_fin.consent_class(t.operation)='Unknown')) THEN RAISE EXCEPTION 'consent_history_migration'; END IF;
 IF EXISTS(SELECT 1 FROM gf_fin.project p LEFT JOIN (SELECT workspace_id,project_id,count(*) AS n FROM gf_fin.consent GROUP BY 1,2) c USING(workspace_id,project_id)
 WHERE p.profile='dual-adaptive/v2' AND p.consent_count<>coalesce(c.n,0)) THEN RAISE EXCEPTION 'consent_count_migration';END IF;
END $$;
WITH counts AS (
 SELECT c.workspace_id,c.project_id,count(*) FILTER(WHERE c.used_at IS NULL) AS pending,
 count(*) FILTER(WHERE c.used_at IS NOT NULL AND gf_fin.consent_class(c.command->>'operation')='Settlement') AS settled,
 count(*) FILTER(WHERE c.used_at IS NOT NULL AND gf_fin.consent_class(c.command->>'operation')='Revision') AS revised
 FROM gf_fin.consent c GROUP BY 1,2
), operations AS (
 SELECT t.workspace_id,t.project_id,count(*) FILTER(WHERE gf_fin.consent_class(t.operation)='Revision') AS revised,
 count(*) FILTER(WHERE t.operation='ReviseRate') AS rated FROM gf_fin.transition t GROUP BY 1,2
)
UPDATE gf_fin.project p SET pending_consent_count=coalesce(c.pending,0),settlement_consent_count=coalesce(c.settled,0),revision_consent_count=coalesce(c.revised,0),revision_count=coalesce(o.revised,0),rate_revision_count=coalesce(o.rated,0)
FROM counts c LEFT JOIN operations o USING(workspace_id,project_id)
WHERE p.workspace_id=c.workspace_id AND p.project_id=c.project_id AND p.profile='dual-adaptive/v2';
CREATE OR REPLACE FUNCTION gf_fin.register_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident; a gf_fin.ident;e gf_fin.ident;c jsonb;pr gf_fin.project%ROWTYPE;vf gf_fin.u64;vu gf_fin.u64; accepted gf_fin.u64; binding bytea;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['actorId','evidenceId','validFrom','validUntil','command']);c:=p->'command';
 IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR octet_length(c::text)>65536 THEN RAISE EXCEPTION 'consent_command';END IF;
 w:=gf_fin.ident_field(c,'workspaceId');j:=gf_fin.ident_field(c,'projectId');a:=gf_fin.ident_field(p,'actorId');e:=gf_fin.ident_field(p,'evidenceId');vf:=gf_fin.num(p,'validFrom');vu:=gf_fin.num(p,'validUntil');
 PERFORM gf_fin.require_grant(w,'Consent',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR NOT pr.terms_ready OR pr.phase='Closed' OR (CASE WHEN pr.profile='dual-adaptive/v2' THEN pr.pending_consent_count ELSE pr.consent_count END)>=65536 OR pr.head<>gf_fin.num(c,'expectedHead') OR gf_fin.num(c,'at')<pr.last_at OR NOT(vf<=gf_fin.num(c,'at') AND gf_fin.num(c,'at')<vu) THEN RAISE EXCEPTION 'consent_window_head';END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 IF gf_fin.is_runtime() THEN accepted:=gf_fin.now_ms();IF accepted>=vu OR gf_fin.num(c,'at')<accepted-60000 OR gf_fin.num(c,'at')>accepted+86400000 THEN RAISE EXCEPTION 'server_consent_window';END IF;END IF;
 -- Sólo consentimientos nuevos de liquidación del perfil sucesor.
 IF pr.profile='dual-adaptive/v2' AND c->>'operation'='Settle' THEN
  binding:=gf_fin.settlement_binding(w,j,c,pr);
 END IF;
 PERFORM gf_fin.mark_evidence(w,j,e);
 INSERT INTO gf_fin.consent(workspace_id,project_id,evidence_id,actor_id,login_name,command,valid_from,valid_until,used_at,settlement_binding) VALUES(w,j,e,a,gf_fin.caller(w),c,vf,vu,NULL,binding);
 IF pr.profile='dual-adaptive/v2' THEN
  UPDATE gf_fin.project z SET pending_consent_count=pr.pending_consent_count+1 WHERE z.workspace_id=w AND z.project_id=j;
 ELSE
  UPDATE gf_fin.project z SET consent_count=pr.consent_count+1 WHERE z.workspace_id=w AND z.project_id=j;
 END IF;
 RETURN jsonb_build_object('status','Consented','evidenceId',e,'externalTransfer',false);
END $$;

CREATE OR REPLACE FUNCTION gf_fin.consume_consents(w gf_fin.ident,j gf_fin.ident,p jsonb,ids jsonb,actors text[],t numeric,u numeric,h bigint) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE e jsonb; c gf_fin.consent%ROWTYPE; seen text[]:='{}';out jsonb:='[]'; pr gf_fin.project%ROWTYPE; binding bytea; bound boolean:=false; n integer; family text;
BEGIN
 IF gf_fin.is_runtime() THEN
  -- Valor instalado sólo por apply_transition después del lock y del control del reloj.
  u:=greatest(u,nullif(current_setting('gf.fin_accepted_at',true),'')::numeric+1);
 END IF;
 IF jsonb_typeof(ids) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'consents';END IF;
 IF actors IS NULL OR jsonb_array_length(ids)<>cardinality(actors) OR cardinality(actors)>512 THEN RAISE EXCEPTION 'consents';END IF;
 -- El lock del proyecto ya fue tomado por apply_transition. Una sola
 -- observación por orden, nunca una lectura de términos por firmante.
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j;
 IF NOT FOUND THEN RAISE EXCEPTION 'consent_project'; END IF;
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
-- Cancelación propia, no altera contenido ni elimina reserva de identidad.
CREATE FUNCTION gf_fin.cancel_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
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
  UPDATE gf_fin.project z SET pending_consent_count=z.pending_consent_count-1 WHERE z.workspace_id=w AND z.project_id=j;
 END IF;
 RETURN jsonb_build_object('status',coalesce(c.retired_reason,'Cancelled'),'evidenceId',e,'externalTransfer',false);
END $$;
-- Limpieza acotada por lote; no acepta tiempo de cliente ni vence registros ajenos
-- por decisión discrecional. Autorización institucional Execute, no autorización de gasto.
CREATE FUNCTION gf_fin.expire_consents(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident;a gf_fin.ident;pr gf_fin.project%ROWTYPE;cutoff gf_fin.u64;n integer;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','executorId']);
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');a:=gf_fin.ident_field(p,'executorId');
 PERFORM gf_fin.require_grant(w,'Execute',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR pr.profile<>'dual-adaptive/v2' THEN RAISE EXCEPTION 'consent_project'; END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 cutoff:=CASE WHEN gf_fin.is_runtime() THEN greatest(pr.last_at,gf_fin.now_ms()) ELSE pr.last_at END;
 WITH batch AS (SELECT z.evidence_id FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.used_at IS NULL AND z.retired_reason IS NULL AND z.valid_until<=cutoff ORDER BY z.valid_until,z.evidence_id LIMIT 256)
 UPDATE gf_fin.consent z SET retired_reason='Expired',retired_at=cutoff FROM batch b WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=b.evidence_id;
 GET DIAGNOSTICS n=ROW_COUNT;
 UPDATE gf_fin.project z SET pending_consent_count=z.pending_consent_count-n WHERE z.workspace_id=w AND z.project_id=j AND n>0;
 RETURN jsonb_build_object('status','ExpiredBatch','expired',n,'pending',pr.pending_consent_count-n,'externalTransfer',false);
END $$;
CREATE FUNCTION gf_fin.read_consent_usage(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE pr gf_fin.project%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501'; END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j;
 IF NOT FOUND OR pr.profile<>'dual-adaptive/v2' THEN RAISE EXCEPTION 'consent_project'; END IF;
 RETURN jsonb_build_object('pending',pr.pending_consent_count,'settlementConsumed',pr.settlement_consent_count,'revisionConsumed',pr.revision_consent_count,'revisions',pr.revision_count,'rateRevisions',pr.rate_revision_count);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.cancel_consent(jsonb) TO gf_fin_consenter;
GRANT EXECUTE ON FUNCTION gf_fin.expire_consents(jsonb) TO gf_fin_writer;
GRANT EXECUTE ON FUNCTION gf_fin.read_consent_usage(gf_fin.ident,gf_fin.ident) TO gf_fin_reader;
COMMIT;
