-- CORE-12B.3: separar selección y actualización de expiración.
-- Instalar fuera de servicio después de 022. No modifica datos ni ACL.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE OR REPLACE FUNCTION gf_fin.expire_consents_detail(p jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident;a gf_fin.ident;pr gf_fin.project%ROWTYPE;cutoff gf_fin.u64;n integer; protected_n integer; retired_ids jsonb; batch_ids gf_fin.ident[];
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['workspaceId','projectId','executorId']);
 w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');a:=gf_fin.ident_field(p,'executorId');
 PERFORM gf_fin.require_grant(w,'Execute',a);
 SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j FOR UPDATE;
 IF NOT FOUND OR pr.profile<>'dual-adaptive/v2' THEN RAISE EXCEPTION 'consent_project'; END IF;
 PERFORM gf_fin.check_clock_mode(pr.clock_mode);
 cutoff:=CASE WHEN gf_fin.is_runtime() THEN greatest(pr.last_at,gf_fin.now_ms()) ELSE pr.last_at END;
 -- Mantener lock de proyecto y cutoff único. Seleccionar identidades reales,
 -- no inferir ausencia a partir del contador. La selección está acotada a 256.
 SELECT array_agg(q.evidence_id) INTO batch_ids FROM (
  SELECT z.evidence_id FROM gf_fin.consent z WHERE z.workspace_id=w AND z.project_id=j AND z.used_at IS NULL AND z.retired_reason IS NULL AND z.valid_until<=cutoff ORDER BY z.valid_until,z.evidence_id LIMIT 256
 ) q;
 IF batch_ids IS NULL THEN
  n:=0;protected_n:=0;retired_ids:='[]'::jsonb;
 ELSE
  -- Las escrituras legítimas sobre consentimientos se serializan con el
  -- mismo lock de proyecto. No se ejecuta el UPDATE cuando el lote es vacío.
  WITH retired AS (UPDATE gf_fin.consent z SET retired_reason='Expired',retired_at=cutoff WHERE z.workspace_id=w AND z.project_id=j AND z.evidence_id=ANY(batch_ids) RETURNING z.protected_slot,z.evidence_id)
   SELECT count(*),count(protected_slot),coalesce(jsonb_agg(evidence_id ORDER BY evidence_id),'[]'::jsonb) INTO n,protected_n,retired_ids FROM retired;
  IF n<>cardinality(batch_ids) THEN RAISE EXCEPTION 'consent_expiration_batch_changed';END IF;
  UPDATE gf_fin.project z SET pending_consent_count=z.pending_consent_count-n,protected_pending_count=z.protected_pending_count-protected_n WHERE z.workspace_id=w AND z.project_id=j AND n>0;
 END IF;
 RETURN jsonb_build_object('status','ExpiredBatch','expired',n,'pending',pr.pending_consent_count-n,'externalTransfer',false,'cutoff',cutoff::text,'expiredEvidenceIds',retired_ids);
END $$;
COMMIT;
