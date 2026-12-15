-- GF-CORE-10C: observación coherente y acotada para AE/GM, sin replay.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE FUNCTION gf_fin.read_planning(w gf_fin.ident,j gf_fin.ident) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=session_user AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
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
REVOKE ALL ON FUNCTION gf_fin.read_planning(gf_fin.ident,gf_fin.ident) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.read_planning(gf_fin.ident,gf_fin.ident) TO gf_fin_reader;
COMMIT;
