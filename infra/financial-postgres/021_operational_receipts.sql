-- CORE-12B.2: evidencia operativa para siete acciones sin recibo económico.
-- Instalar fuera de servicio; sin backfill ni cambios de datos previos.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE TABLE gf_fin.operational_receipt (
 workspace_id gf_fin.ident NOT NULL,
 principal_id text COLLATE "C" NOT NULL CHECK(length(principal_id)=71 AND principal_id ~ '^iss-v1:[0-9a-f]{64}$'),
 operation_id uuid NOT NULL,
 project_id gf_fin.ident NOT NULL,
 kind text NOT NULL CHECK(kind IN ('openProject','configureTerms','accreditIncome','registerConsent','registerPartitionConsent','cancelConsent','expireConsents')),
 command_digest bytea NOT NULL CHECK(octet_length(command_digest)=32),
 result jsonb CHECK(result IS NULL OR (jsonb_typeof(result)='object' AND octet_length(result::text)<=65536)),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,principal_id,operation_id)
);
-- No acceso directo al runtime; únicamente propietario de funciones cerradas.
REVOKE ALL ON TABLE gf_fin.operational_receipt FROM PUBLIC;
CREATE POLICY operational_owner_scope ON gf_fin.operational_receipt TO gf_fin_owner
 USING (NOT (SELECT gf_fin.is_runtime()) OR (workspace_id::text=(SELECT current_setting('gf.fin_workspace',true)) AND principal_id=(SELECT current_setting('gf.fin_principal',true))))
 WITH CHECK (NOT (SELECT gf_fin.is_runtime()) OR (workspace_id::text=(SELECT current_setting('gf.fin_workspace',true)) AND principal_id=(SELECT current_setting('gf.fin_principal',true))));
ALTER TABLE gf_fin.operational_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE gf_fin.operational_receipt FORCE ROW LEVEL SECURITY;
-- Un solo algoritmo de expiración: conservar respuesta histórica y registrar
-- el conjunto real de evidencias del UPDATE RETURNING en la nueva ruta.
CREATE FUNCTION gf_fin.expire_consents_detail(p jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident;a gf_fin.ident;pr gf_fin.project%ROWTYPE;cutoff gf_fin.u64;n integer; protected_n integer; retired_ids jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','executorId']);
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');a:=gf_fin.ident_field(p,'executorId');
 PERFORM gf_fin.require_grant(w,'Execute',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR pr.profile<>'dual-adaptive/v2' THEN RAISE EXCEPTION 'consent_project'; END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 cutoff:=CASE WHEN gf_fin.is_runtime() THEN greatest(pr.last_at,gf_fin.now_ms()) ELSE pr.last_at END;
 WITH batch AS (SELECT z.evidence_id FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.used_at IS NULL AND z.retired_reason IS NULL AND z.valid_until<=cutoff ORDER BY z.valid_until,z.evidence_id LIMIT 256)
, retired AS (UPDATE gf_fin.consent z SET retired_reason='Expired',retired_at=cutoff FROM batch b WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=b.evidence_id RETURNING z.protected_slot,z.evidence_id)
 SELECT count(*),count(protected_slot),coalesce(jsonb_agg(evidence_id ORDER BY evidence_id),'[]'::jsonb) INTO n,protected_n,retired_ids FROM retired;
 UPDATE gf_fin.project z SET pending_consent_count=z.pending_consent_count-n,protected_pending_count=z.protected_pending_count-protected_n WHERE z.workspace_id=w AND z.project_id=j AND n>0;
 RETURN jsonb_build_object('status','ExpiredBatch','expired',n,'pending',pr.pending_consent_count-n,'externalTransfer',false,'cutoff',cutoff::text,'expiredEvidenceIds',retired_ids);
END $$;

CREATE OR REPLACE FUNCTION gf_fin.expire_consents(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN RETURN gf_fin.expire_consents_detail(p)-ARRAY['cutoff','expiredEvidenceIds']; END $$;
CREATE FUNCTION gf_fin.operational_project(w gf_fin.ident,k text,p jsonb) RETURNS gf_fin.ident
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE scope jsonb; scope_field text:='workspaceId'; lim integer;
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR k IS NULL THEN RAISE EXCEPTION 'operational_shape';END IF;
 CASE k
 WHEN 'openProject' THEN lim:=8192;
 WHEN 'configureTerms' THEN lim:=8388608;
 WHEN 'accreditIncome' THEN lim:=8192;
 WHEN 'registerConsent' THEN lim:=70000;
 WHEN 'registerPartitionConsent' THEN lim:=526336; -- margen del envoltorio; el manifiesto conserva su cota original
 WHEN 'cancelConsent' THEN lim:=1024;
 WHEN 'expireConsents' THEN lim:=1024;
 ELSE RAISE EXCEPTION 'operational_action'; END CASE;
 IF octet_length(p::text)>lim THEN RAISE EXCEPTION 'operational_bytes';END IF;
 scope:=CASE WHEN k='registerConsent' THEN p->'command' WHEN k='registerPartitionConsent' THEN p->'selection'->'manifest' ELSE p END;
 IF k='registerPartitionConsent' THEN scope_field:='scopeId';END IF;
 IF gf_fin.ident_field(scope,scope_field) IS DISTINCT FROM w THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 RETURN gf_fin.ident_field(scope,'projectId');
END $$;
CREATE FUNCTION gf_fin.operational_digest(k text,p jsonb) RETURNS bytea
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT sha256(convert_to('grantflow/operational/pg-jsonb/v1|'||k||'|'||p::text,'UTF8'))
$$;
CREATE FUNCTION gf_fin.execute_operational(w gf_fin.ident,op uuid,k text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text; j gf_fin.ident; answer jsonb;
BEGIN
 IF NOT pg_has_role(session_user,'gf_fin_runtime_writer','MEMBER') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 actor:=gf_fin.caller(w);
 IF op IS NULL OR op::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN RAISE EXCEPTION 'operational_identity';END IF;
 j:=gf_fin.operational_project(w,k,p);
 -- Comprobar la facultad vigente ANTES de observar/colisionar con el UUID.
 -- El puerto original repite su comprobación; conserva íntegro su contrato.
 CASE k
 WHEN 'openProject','configureTerms' THEN PERFORM gf_fin.require_grant(w,'Configure',gf_fin.ident_field(p,'openerId'));
 WHEN 'accreditIncome' THEN PERFORM gf_fin.require_grant(w,'Accredit',gf_fin.ident_field(p,'sourceId'));
 WHEN 'registerConsent','registerPartitionConsent','cancelConsent' THEN PERFORM gf_fin.require_grant(w,'Consent',gf_fin.ident_field(p,'actorId'));
 WHEN 'expireConsents' THEN PERFORM gf_fin.require_grant(w,'Execute',gf_fin.ident_field(p,'executorId'));
 ELSE RAISE EXCEPTION 'operational_action';END CASE;
 -- Reservar antes de cualquier efecto: conflicto de PK no vuelve a ejecutar.
 -- Un rechazo o rollback elimina la reserva junto con todos los efectos.
 INSERT INTO gf_fin.operational_receipt(workspace_id,principal_id,operation_id,project_id,kind,command_digest)
 VALUES(w,actor,op,j,k,gf_fin.operational_digest(k,p)) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'operational_identity_used';END IF;
 -- Las funciones originales conservan sus grants, locks y validaciones.
 CASE k
 WHEN 'openProject' THEN answer:=gf_fin.open_capital_project_v2(p);
 WHEN 'configureTerms' THEN answer:=gf_fin.configure_terms(p);
 WHEN 'accreditIncome' THEN answer:=gf_fin.accredit_income(p);
 WHEN 'registerConsent' THEN answer:=gf_fin.register_consent(p);
 WHEN 'registerPartitionConsent' THEN answer:=gf_fin.register_partition_consent(p);
 WHEN 'cancelConsent' THEN answer:=gf_fin.cancel_consent(p);
 WHEN 'expireConsents' THEN answer:=gf_fin.expire_consents_detail(p);
 ELSE RAISE EXCEPTION 'operational_action';END CASE;
 IF jsonb_typeof(answer) IS DISTINCT FROM 'object' OR jsonb_typeof(answer->'status') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'operational_result';END IF;
 UPDATE gf_fin.operational_receipt z SET result=answer WHERE z.workspace_id=w AND z.principal_id=actor AND z.operation_id=op AND z.result IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'operational_reservation';END IF;
 RETURN CASE WHEN k='expireConsents' THEN answer-ARRAY['cutoff','expiredEvidenceIds'] ELSE answer END;
END $$;
CREATE FUNCTION gf_fin.reconcile_operational(w gf_fin.ident,op uuid,k text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text;j gf_fin.ident;stored gf_fin.operational_receipt%ROWTYPE;
BEGIN
 IF NOT pg_has_role(session_user,'gf_fin_runtime_writer','MEMBER') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 actor:=gf_fin.caller(w);
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=actor AND g.capability='OwnReceipt' AND g.actor_id='workspace') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 IF op IS NULL OR op::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN RAISE EXCEPTION 'operational_identity';END IF;
 j:=gf_fin.operational_project(w,k,p);
 SELECT * INTO stored FROM gf_fin.operational_receipt z WHERE z.workspace_id=w AND z.principal_id=actor AND z.operation_id=op;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','NotObserved');END IF;
 IF stored.project_id IS DISTINCT FROM j OR stored.kind IS DISTINCT FROM k OR stored.command_digest IS DISTINCT FROM gf_fin.operational_digest(k,p) THEN RETURN jsonb_build_object('status','Conflict');END IF;
 IF stored.result IS NULL THEN RAISE EXCEPTION 'operational_incomplete';END IF;
 RETURN jsonb_build_object('status','Confirmed','receipt',CASE WHEN k='expireConsents' THEN stored.result-ARRAY['cutoff','expiredEvidenceIds'] ELSE stored.result END);
END $$;
REVOKE ALL ON FUNCTION gf_fin.expire_consents_detail(jsonb),gf_fin.operational_project(gf_fin.ident,text,jsonb),gf_fin.operational_digest(text,jsonb),gf_fin.execute_operational(gf_fin.ident,uuid,text,jsonb),gf_fin.reconcile_operational(gf_fin.ident,uuid,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.execute_operational(gf_fin.ident,uuid,text,jsonb),gf_fin.reconcile_operational(gf_fin.ident,uuid,text,jsonb) TO gf_fin_runtime_writer;
COMMIT;
