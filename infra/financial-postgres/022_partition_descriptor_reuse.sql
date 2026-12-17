-- CORE-12B.3: reutilización exacta de evidencia estructural persistida.
-- Instalar fuera de servicio, después de 021. No cambia datos, tablas ni contratos.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE FUNCTION gf_fin.partition_registered_descriptor(m jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE raw text; material text; lines_material text; candidate gf_fin.ident; d jsonb;
BEGIN
 -- Esta derivación NO valida el wire ni acredita autoridad. Sólo localiza
 -- un manifiesto previamente validado por partition_descriptor y persistido.
 -- Acotar la derivación antes de expandir; conservar el rechazo original.
 IF jsonb_typeof(m)='object' AND jsonb_typeof(m->'lines')='array' THEN
  raw:=m::text;
  IF octet_length(raw)<=524288 AND jsonb_array_length(m->'lines') BETWEEN 2 AND 256 THEN
   material:=concat_ws('|','grantflow/partition-plan/v2',m->>'profile',m->>'scopeId',m->>'projectId',m->>'unitId',m->>'assetId',m->>'at',m->>'validUntil',m->>'rateVersion',m->>'rateEvidenceId',m->>'atomicity');
   SELECT string_agg(concat_ws('|',x->>'partition',
    x->'line'->>'commitmentId',x->'line'->>'needId',x->'line'->>'recipientId',
    x->'line'->>'amount',x->'line'->>'recognizedQuanta',x->'line'->>'commitmentVersion',
    x->'line'->>'agreementVersion',x->'line'->>'agreementEvidenceId',
    x->'line'->>'valuationVersion',x->'line'->>'valuationEvidenceId',
    x->'line'->>'authorizationVersion',x->'line'->>'authorizationEvidenceId'),chr(10) ORDER BY ord)
   INTO lines_material FROM jsonb_array_elements(m->'lines') WITH ORDINALITY z(x,ord);
   candidate:=('part-v2:'||encode(sha256(convert_to(material||chr(10)||lines_material,'UTF8')),'hex'))::gf_fin.ident;
   -- PK existente, scope completo, identidad calculada por SP y comparación
   -- textual canónica con collation C. Ni siquiera una colisión permite el hit
   -- si difiere algún tipo, campo, valor u orden de las líneas.
   SELECT jsonb_build_object('planId',z.plan_id,'childCount',z.child_count) INTO d
   FROM gf_fin.partition_plan z
   WHERE z.workspace_id=(m->>'scopeId') COLLATE "C" AND z.project_id=(m->>'projectId') COLLATE "C"
     AND z.plan_id=candidate AND z.manifest::text COLLATE "C"=raw COLLATE "C";
   IF FOUND THEN
    -- 010 exigía que un compromiso no cruzara hijos, pero todavía no
    -- exigía una única versión base por compromiso. 012 cambió exactamente
    -- ese predicado. No rehabilitar un manifiesto antiguo no conforme a 012.
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m->'lines') z(row_value)
      GROUP BY z.row_value->'line'->>'commitmentId'
      HAVING count(DISTINCT z.row_value->'line'->>'commitmentVersion')>1) THEN
     RETURN d;
    END IF;
   END IF;
  END IF;
 END IF;
 -- Incluye primer registro, manifiesto alterado, wire inválido o plan no visible.
 RETURN gf_fin.partition_descriptor(m);
END $$;
REVOKE ALL ON FUNCTION gf_fin.partition_registered_descriptor(jsonb) FROM PUBLIC;
-- El resto de la selección 013 se conserva literalmente; check_joint_partition
-- sigue leyendo términos vigentes. Binding, versiones, grants, locks, efectos,
-- recibos y reconciliación no cambian.
CREATE OR REPLACE FUNCTION gf_fin.partition_selection(p jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE m jsonb;d jsonb;i integer;v numeric;w gf_fin.ident;j gf_fin.ident;pr gf_fin.project%ROWTYPE;oid gf_fin.ident;ls jsonb;
BEGIN
 PERFORM gf_fin.fields(p,ARRAY['manifest','index','expectedHead','executorId']);m:=p->'manifest';d:=gf_fin.partition_registered_descriptor(m);
 v:=gf_fin.num(p,'index');IF v>255 OR v>=(d->>'childCount')::integer THEN RAISE EXCEPTION 'partition_index';END IF;i:=v::integer;
 PERFORM gf_fin.num(p,'expectedHead')::gf_fin.u64;PERFORM gf_fin.ident_field(p,'executorId');
 w:=gf_fin.ident_field(m,'scopeId');j:=gf_fin.ident_field(m,'projectId');SELECT * INTO pr FROM gf_fin.project z WHERE z.workspace_id=w AND z.project_id=j;
 IF NOT FOUND OR pr.profile<>m->>'profile' OR pr.budget_unit_id<>m->>'unitId' OR pr.asset_id<>m->>'assetId' THEN RAISE EXCEPTION 'partition_scope';END IF;
 PERFORM gf_fin.check_joint_partition(w,j,m->'lines');
 oid:=((d->>'planId')||':'||i::text)::gf_fin.ident;
 SELECT jsonb_agg(z.v->'line' ORDER BY z.n) INTO ls FROM jsonb_array_elements(m->'lines') WITH ORDINALITY z(v,n) WHERE z.v->>'partition'=i::text;
 RETURN d||jsonb_build_object('command',jsonb_build_object('workspaceId',w,'projectId',j,'requestId',oid,'executorId',p->>'executorId','expectedHead',p->>'expectedHead','operation','Settle','at',m->>'at','validUntil',m->>'validUntil','atomicity','Atomic','orderId',oid,'rateVersion',m->>'rateVersion','rateEvidenceId',m->>'rateEvidenceId','lines',ls));
END $$;
COMMIT;
