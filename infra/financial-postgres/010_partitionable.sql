-- CORE-12A candidato: manifiesto explícito, órdenes hijas indivisibles, sin reserva global.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
-- Evitar reinterpretar identidades previas del perfil sucesor.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM gf_fin.transition t JOIN gf_fin.project p USING(workspace_id,project_id) WHERE p.profile='dual-adaptive/v2' AND (t.order_id LIKE 'part-v2:%' OR t.command->>'requestId' LIKE 'part-v2:%'))
 OR EXISTS(SELECT 1 FROM gf_fin.consent c JOIN gf_fin.project p USING(workspace_id,project_id) WHERE p.profile='dual-adaptive/v2' AND (c.command->>'orderId' LIKE 'part-v2:%' OR c.command->>'requestId' LIKE 'part-v2:%'))
 OR EXISTS(SELECT 1 FROM gf_fin.receipt r JOIN gf_fin.project p USING(workspace_id,project_id) WHERE p.profile='dual-adaptive/v2' AND r.request_id LIKE 'part-v2:%') THEN RAISE EXCEPTION 'partition_namespace_migration'; END IF;
END $$;
CREATE TABLE gf_fin.partition_plan (
 workspace_id gf_fin.ident NOT NULL, project_id gf_fin.ident NOT NULL, plan_id gf_fin.ident NOT NULL,
 manifest jsonb NOT NULL, child_count integer NOT NULL CHECK(child_count BETWEEN 2 AND 256),
 PRIMARY KEY(workspace_id,project_id,plan_id), FOREIGN KEY(workspace_id,project_id) REFERENCES gf_fin.project
);
REVOKE ALL ON gf_fin.partition_plan FROM PUBLIC,gf_fin_consenter,gf_fin_writer,gf_fin_reader,gf_fin_runtime_reader,gf_fin_runtime_writer,gf_fin_config,gf_fin_attestor;
-- Validación independiente del wire común. No hay autoridad ni saldo derivado de un hash.
CREATE FUNCTION gf_fin.partition_descriptor(m jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE x jsonb;l jsonb;k text;v numeric;g integer;ng integer:=0;n integer; prev_c text;prev_n text;cc text;nn text;material text;row_parts text[];rows text[]:='{}';
 keys text[]:=ARRAY['commitmentId','needId','recipientId','amount','recognizedQuanta','commitmentVersion','agreementVersion','agreementEvidenceId','valuationVersion','valuationEvidenceId','authorizationVersion','authorizationEvidenceId'];
BEGIN
 IF octet_length(m::text)>524288 THEN RAISE EXCEPTION 'partition_manifest';END IF;
 PERFORM gf_fin.fields(m,ARRAY['profile','scopeId','projectId','unitId','assetId','at','validUntil','rateVersion','rateEvidenceId','atomicity','lines']);
 IF gf_fin.str(m,'profile')<>'dual-adaptive/v2' OR gf_fin.str(m,'atomicity')<>'Partitionable' OR gf_fin.num(m,'at')::gf_fin.u64>=gf_fin.num(m,'validUntil')::gf_fin.u64 OR gf_fin.num(m,'rateVersion')::gf_fin.u64=0 THEN RAISE EXCEPTION 'partition_manifest';END IF;
 FOREACH k IN ARRAY ARRAY['scopeId','projectId','unitId','assetId','rateEvidenceId'] LOOP PERFORM gf_fin.ident_field(m,k);END LOOP;
 n:=jsonb_array_length(gf_fin.arr(m,'lines',256));IF n<2 THEN RAISE EXCEPTION 'partition_manifest';END IF;
 material:=concat_ws('|','grantflow/partition-plan/v2',m->>'profile',m->>'scopeId',m->>'projectId',m->>'unitId',m->>'assetId',m->>'at',m->>'validUntil',m->>'rateVersion',m->>'rateEvidenceId',m->>'atomicity');
 FOR x IN SELECT value FROM jsonb_array_elements(m->'lines') LOOP
  PERFORM gf_fin.fields(x,ARRAY['partition','line']);v:=gf_fin.num(x,'partition');IF v>255 THEN RAISE EXCEPTION 'partition_manifest';END IF;g:=v::integer;
  IF g>ng THEN RAISE EXCEPTION 'partition_manifest';END IF;IF g=ng THEN ng:=ng+1;END IF;
  l:=x->'line';PERFORM gf_fin.fields(l,keys);row_parts:=ARRAY[x->>'partition'];
  FOREACH k IN ARRAY keys LOOP
   IF k IN ('amount','recognizedQuanta','commitmentVersion','agreementVersion','valuationVersion','authorizationVersion') THEN
    v:=gf_fin.num(l,k);IF v=0 THEN RAISE EXCEPTION 'partition_manifest';END IF;IF k='amount' THEN PERFORM v::gf_fin.u64;END IF;
   ELSE PERFORM gf_fin.ident_field(l,k);END IF;
   row_parts:=array_append(row_parts,l->>k);
  END LOOP;
  cc:=l->>'commitmentId';nn:=l->>'needId';
  IF prev_c IS NOT NULL AND (prev_c COLLATE "C">cc COLLATE "C" OR (prev_c=cc AND prev_n COLLATE "C">=nn COLLATE "C")) THEN RAISE EXCEPTION 'partition_manifest';END IF;
  prev_c:=cc;prev_n:=nn;rows:=array_append(rows,array_to_string(row_parts,'|'));
 END LOOP;
 IF ng<2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'lines') z(row_value) GROUP BY z.row_value->>'partition' HAVING count(*)>16)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'lines') z(row_value) GROUP BY z.row_value->'line'->>'commitmentId' HAVING count(DISTINCT z.row_value->>'partition')>1)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'lines') z(row_value) GROUP BY z.row_value->'line'->>'needId' HAVING count(DISTINCT z.row_value->>'partition')>1) THEN RAISE EXCEPTION 'partition_manifest';END IF;
 RETURN jsonb_build_object('planId','part-v2:'||encode(sha256(convert_to(material||chr(10)||array_to_string(rows,chr(10)),'UTF8')),'hex'),'childCount',ng);
END $$;
CREATE FUNCTION gf_fin.partition_selection(p jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE m jsonb;d jsonb;i integer;v numeric;w gf_fin.ident;j gf_fin.ident;pr gf_fin.project%ROWTYPE;oid gf_fin.ident;ls jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['manifest','index','expectedHead','executorId']);m:=p->'manifest';d:=gf_fin.partition_descriptor(m);
 v:=gf_fin.num(p,'index');IF v>255 OR v>=(d->>'childCount')::integer THEN RAISE EXCEPTION 'partition_index';END IF;i:=v::integer;
 PERFORM gf_fin.num(p,'expectedHead')::gf_fin.u64;PERFORM gf_fin.ident_field(p,'executorId');
 w:=gf_fin.ident_field(m,'scopeId');j:=gf_fin.ident_field(m,'projectId');SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j;
 IF NOT FOUND OR pr.profile<>m->>'profile' OR pr.budget_unit_id<>m->>'unitId' OR pr.asset_id<>m->>'assetId' THEN RAISE EXCEPTION 'partition_scope';END IF;
 oid:=((d->>'planId')||':'||i::text)::gf_fin.ident;
 SELECT jsonb_agg(z.v->'line' ORDER BY z.n) INTO ls FROM jsonb_array_elements(m->'lines') WITH ORDINALITY z(v,n) WHERE z.v->>'partition'=i::text;
 RETURN d||jsonb_build_object('command',jsonb_build_object('workspaceId',w,'projectId',j,'requestId',oid,'executorId',p->>'executorId','expectedHead',p->>'expectedHead','operation','Settle','at',m->>'at','validUntil',m->>'validUntil','atomicity','Atomic','orderId',oid,'rateVersion',m->>'rateVersion','rateEvidenceId',m->>'rateEvidenceId','lines',ls));
END $$;
-- Encapsular las rutas antiguas. Las funciones internas conservan el control de autorización,
-- reloj, lock, evidencias, recibo y efectos 008/009; ningún rol de servicio las invoca directamente.
ALTER FUNCTION gf_fin.apply_income(jsonb) RENAME TO apply_income_internal_004;
REVOKE ALL ON FUNCTION gf_fin.apply_income_internal_004(jsonb) FROM PUBLIC,gf_fin_consenter,gf_fin_writer,gf_fin_runtime_writer,gf_fin_runtime_reader,gf_fin_reader,gf_fin_config,gf_fin_attestor;
ALTER FUNCTION gf_fin.register_consent(jsonb) RENAME TO register_consent_internal_009;
ALTER FUNCTION gf_fin.apply_transition(jsonb,jsonb) RENAME TO apply_transition_internal_008;
REVOKE ALL ON FUNCTION gf_fin.register_consent_internal_009(jsonb) FROM PUBLIC,gf_fin_consenter,gf_fin_writer,gf_fin_runtime_writer,gf_fin_runtime_reader,gf_fin_reader,gf_fin_config,gf_fin_attestor;
REVOKE ALL ON FUNCTION gf_fin.apply_transition_internal_008(jsonb,jsonb) FROM PUBLIC,gf_fin_consenter,gf_fin_writer,gf_fin_runtime_writer,gf_fin_runtime_reader,gf_fin_reader,gf_fin_config,gf_fin_attestor;
CREATE FUNCTION gf_fin.guard_partition_namespace(p jsonb,cap text,actor gf_fin.ident) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE w gf_fin.ident;j gf_fin.ident;BEGIN
 IF coalesce(p->>'orderId','') LIKE 'part-v2:%' OR coalesce(p->>'requestId','') LIKE 'part-v2:%' THEN
  w:=gf_fin.ident_field(p,'workspaceId');j:=gf_fin.ident_field(p,'projectId');PERFORM gf_fin.require_grant(w,cap,actor);
  IF EXISTS(SELECT 1 FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j AND z.profile='dual-adaptive/v2') THEN RAISE EXCEPTION 'partition_manifest_required';END IF;
 END IF;
END $$;
CREATE FUNCTION gf_fin.apply_income(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN PERFORM gf_fin.guard_partition_namespace(p,'Write',gf_fin.ident_field(p,'funderId'));RETURN gf_fin.apply_income_internal_004(p);END $$;
CREATE FUNCTION gf_fin.register_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN PERFORM gf_fin.guard_partition_namespace(p->'command','Consent',gf_fin.ident_field(p,'actorId'));RETURN gf_fin.register_consent_internal_009(p);END $$;
CREATE FUNCTION gf_fin.apply_transition(p jsonb,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN PERFORM gf_fin.guard_partition_namespace(p,'Execute',gf_fin.ident_field(p,'executorId'));RETURN gf_fin.apply_transition_internal_008(p,ids);END $$;
CREATE FUNCTION gf_fin.register_partition_consent(p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE m jsonb;q jsonb;c jsonb;d jsonb;w gf_fin.ident;j gf_fin.ident;a gf_fin.ident;pid gf_fin.ident;result jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['actorId','evidenceId','validFrom','validUntil','selection']);q:=p->'selection';m:=q->'manifest';w:=gf_fin.ident_field(m,'scopeId');j:=gf_fin.ident_field(m,'projectId');a:=gf_fin.ident_field(p,'actorId');PERFORM gf_fin.require_grant(w,'Consent',a);
 d:=gf_fin.partition_selection(q);c:=d->'command';pid:=(d->>'planId')::gf_fin.ident;
 result:=gf_fin.register_consent_internal_009((p-'selection')||jsonb_build_object('command',c));
 -- El lock de proyecto de registro sigue tomado. Una sola copia por identidad de plan.
 INSERT INTO gf_fin.partition_plan VALUES(w,j,pid,m,(d->>'childCount')::integer) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM gf_fin.partition_plan z WHERE z.workspace_id=w AND z.project_id=j AND z.plan_id=pid AND z.manifest=m) THEN RAISE EXCEPTION 'partition_identity';END IF;
 RETURN result||jsonb_build_object('planId',pid,'orderId',c->>'orderId');
END $$;
CREATE FUNCTION gf_fin.apply_partition(p jsonb,ids jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE m jsonb:=p->'manifest';c jsonb;d jsonb;w gf_fin.ident;j gf_fin.ident;pid gf_fin.ident;result jsonb;
BEGIN
 w:=gf_fin.ident_field(m,'scopeId');j:=gf_fin.ident_field(m,'projectId');PERFORM gf_fin.require_grant(w,'Execute',gf_fin.ident_field(p,'executorId'));
 d:=gf_fin.partition_selection(p);c:=d->'command';pid:=(d->>'planId')::gf_fin.ident;
 IF NOT EXISTS(SELECT 1 FROM gf_fin.partition_plan z WHERE z.workspace_id=w AND z.project_id=j AND z.plan_id=pid AND z.manifest=m) THEN RAISE EXCEPTION 'partition_unregistered';END IF;
 result:=gf_fin.apply_transition_internal_008(c,ids);
 RETURN result||jsonb_build_object('planId',pid,'partitionIndex',p->>'index','orderId',c->>'orderId');
END $$;
CREATE FUNCTION gf_fin.read_partition_progress(w gf_fin.ident,j gf_fin.ident,pid gf_fin.ident) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE p gf_fin.partition_plan%ROWTYPE;done jsonb;BEGIN
 IF NOT EXISTS(SELECT 1 FROM gf_fin.scope_grant g WHERE g.workspace_id=w AND g.login_name=gf_fin.caller(w) AND g.capability='Read') THEN RAISE EXCEPTION 'authority' USING ERRCODE='42501';END IF;
 PERFORM gf_fin.check_project_mode(w,j);
 SELECT * INTO p FROM gf_fin.partition_plan z WHERE z.workspace_id=w AND z.project_id=j AND z.plan_id=pid;IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('index',i::text,'orderId',t.order_id,'successor',t.successor::text) ORDER BY i),'[]'::jsonb) INTO done FROM generate_series(0,p.child_count-1) gs(i) JOIN gf_fin.transition t ON t.workspace_id=w AND t.project_id=j AND t.order_id=(pid||':'||i::text);
 RETURN jsonb_build_object('planId',pid,'manifest',p.manifest,'applied',done,'externalTransfer',false);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA gf_fin FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.register_consent(jsonb),gf_fin.register_partition_consent(jsonb) TO gf_fin_consenter;
GRANT EXECUTE ON FUNCTION gf_fin.apply_income(jsonb),gf_fin.apply_transition(jsonb,jsonb),gf_fin.apply_partition(jsonb,jsonb) TO gf_fin_writer;
GRANT EXECUTE ON FUNCTION gf_fin.read_partition_progress(gf_fin.ident,gf_fin.ident,gf_fin.ident) TO gf_fin_reader;
COMMIT;
