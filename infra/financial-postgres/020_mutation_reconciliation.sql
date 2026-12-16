-- CORE-12B.2: recuperación de recibo exacto, exclusivamente lectura institucional.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE FUNCTION gf_fin.reconcile_mutation(w gf_fin.ident,kind text,p jsonb,ids jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text; j gf_fin.ident; req gf_fin.ident; c jsonb; d jsonb; bundle jsonb; stored_command jsonb; stored_result jsonb; pid gf_fin.ident;
BEGIN
 IF NOT pg_has_role(session_user,'gf_fin_runtime_writer','MEMBER') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501'; END IF;
 actor:=gf_fin.caller(w);
 -- Autorización antes del proyecto, manifiesto o recibo. No equivale a permiso de escritura.
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=actor AND g.capability='OwnReceipt' AND g.actor_id='workspace') THEN
  RAISE EXCEPTION 'authority' USING ERRCODE='42501';
 END IF;
 IF kind IS NULL OR kind NOT IN ('applyIncome','applyTransition','applyPartition') OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'recovery_shape';END IF;
 IF kind='applyPartition' THEN
  IF octet_length(p::text)>524288 OR jsonb_typeof(ids) IS DISTINCT FROM 'array' OR jsonb_array_length(ids)>512 OR octet_length(ids::text)>70000 THEN RAISE EXCEPTION 'recovery_shape';END IF;
  IF gf_fin.ident_field(p->'manifest','scopeId') IS DISTINCT FROM w THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
  j:=gf_fin.ident_field(p->'manifest','projectId');PERFORM gf_fin.check_project_mode(w,j);
  -- El descriptor valida el wire y calcula una identidad estable; no ejecuta ni bloquea el proyecto.
  PERFORM gf_fin.fields(p,ARRAY['manifest','index','expectedHead','executorId']);
  d:=gf_fin.partition_descriptor(p->'manifest');pid:=(d->>'planId')::gf_fin.ident;
  IF gf_fin.num(p,'index') >= (d->>'childCount')::integer THEN RAISE EXCEPTION 'partition_index';END IF;
  PERFORM gf_fin.num(p,'expectedHead')::gf_fin.u64;PERFORM gf_fin.ident_field(p,'executorId');
  IF NOT EXISTS(SELECT 1 FROM gf_fin.partition_plan z WHERE z.workspace_id=w AND z.project_id=j AND z.plan_id=pid AND z.manifest=p->'manifest') THEN RETURN jsonb_build_object('status','NotObserved');END IF;
  d:=gf_fin.partition_selection(p);c:=d->'command';req:=gf_fin.ident_field(c,'requestId');bundle:=jsonb_build_object('command',c,'consentIds',ids);
 ELSE
  IF octet_length(p::text)>65536 OR (kind='applyIncome' AND ids IS NOT NULL) OR (kind='applyTransition' AND (jsonb_typeof(ids) IS DISTINCT FROM 'array' OR jsonb_array_length(ids)>512 OR octet_length(ids::text)>70000)) THEN RAISE EXCEPTION 'recovery_shape';END IF;
  IF gf_fin.ident_field(p,'workspaceId') IS DISTINCT FROM w THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
  j:=gf_fin.ident_field(p,'projectId');req:=gf_fin.ident_field(p,'requestId');PERFORM gf_fin.check_project_mode(w,j);
  -- Los hijos sólo se reconcilian con el manifiesto original. No reinterpretar su identidad como Atomic directo.
  IF req LIKE 'part-v2:%' OR coalesce(p->>'orderId','') LIKE 'part-v2:%' THEN RAISE EXCEPTION 'partition_manifest_required';END IF;
  bundle:=CASE WHEN kind='applyIncome' THEN p ELSE jsonb_build_object('command',p,'consentIds',ids) END;
 END IF;
 SELECT z.command,z.result INTO stored_command,stored_result FROM gf_fin.receipt z WHERE z.workspace_id=w AND z.project_id=j AND z.login_name=actor AND z.request_id=req;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','NotObserved');END IF;
 IF stored_command IS DISTINCT FROM bundle THEN RETURN jsonb_build_object('status','Conflict');END IF;
 IF kind='applyPartition' THEN stored_result:=stored_result||jsonb_build_object('planId',pid,'partitionIndex',p->>'index','orderId',req);END IF;
 RETURN jsonb_build_object('status','Confirmed','receipt',stored_result);
END $$;
REVOKE ALL ON FUNCTION gf_fin.reconcile_mutation(gf_fin.ident,text,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.reconcile_mutation(gf_fin.ident,text,jsonb,jsonb) TO gf_fin_runtime_writer;
COMMIT;
