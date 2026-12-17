#!/usr/bin/env python3
"""022: prueba dirigida de equivalencia, reutilización y frontera SQL real."""
import copy
import importlib.util
import json
from pathlib import Path
import sys
sys.dont_write_bytecode = True

def load(name):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(name+'.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

j=load('test-joint-obligations')
s,m,f,b,cap,sql,require,ROOT=j.s,j.m,j.f,j.b,j.cap,j.sql,j.require,j.ROOT

def select_desc(mp,fn='partition_registered_descriptor'):
    return f'SELECT gf_fin.{fn}({b.jsonarg(mp)});'

def select_command(q):
    return json.loads(sql('SELECT gf_fin.partition_selection('+b.jsonarg(q)+');'))

def durable(p):
    # Captura exacta de todos los registros que este cambio podría afectar.
    tables=('project','partition_plan','consent','transition','receipt','operational_receipt','commitment','need','agreement','version_evidence')
    return {t:json.loads(sql(f"SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY to_jsonb(z)::text COLLATE \"C\"),'[]'::jsonb) FROM gf_fin.{t} z WHERE workspace_id='W' AND project_id={b.literal(p)};")) for t in tables}

def fixture(p):
    j.setup(p,17,3)
    return s.manifest(p,['N00','N01','N02'],1,[0,0,1])

# Sonda exclusivamente en el contenedor: falla el validador original. Si el
# hit exacto sobrevive, y un miss/alteración no, se acredita la rama utilizada.
# DDL transaccional; nunca se instala esta sustitución en el producto.
PROBE="""BEGIN;
SET LOCAL ROLE gf_fin_owner;
CREATE OR REPLACE FUNCTION gf_fin.partition_descriptor(m jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
BEGIN RAISE EXCEPTION 'probe_descriptor_called' USING ERRCODE='P2222'; END $$;
"""

def main():
    with f.isolated():
        for n in range(5,22):s.install(next((ROOT/'infra/financial-postgres').glob(f'{n:03d}_*.sql')).name)
        p='REUSE-OLD';mp=fixture(p);q0,q1=s.selections(mp)
        ids0=m.evidence(q0,'old');before=durable(p);before_progress=m.progress(mp)
        old_commands=[select_command(q) for q in (q0,q1)]
        expected=dict(planId=m.pid(mp),childCount=2)
        require(m.js_id(mp)==m.pid(mp) and json.loads(sql(select_desc(mp,'partition_descriptor')))==expected,'identidad previa')
        # Evidencia histórica sintética, NO una trayectoria de liquidación.
        # 010 admitía versiones mezcladas dentro de un compromiso de un hijo;
        # 012 las rechaza. Verificar el descriptor 010 real y preservar la fila.
        legacy=fixture('REUSE-LEGACY');legacy['lines'][1]['line']['commitmentVersion']='2';legacy['lines'][2]['line']['commitmentId']='D'
        old_sql=(ROOT/'infra/financial-postgres/010_partitionable.sql').read_text()
        start=old_sql.index('CREATE FUNCTION gf_fin.partition_descriptor(')
        end=old_sql.index('END $$;',start)+len('END $$;')
        old_fn=old_sql[start:end].replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION',1)
        legacy_desc=json.loads(sql('BEGIN; SET LOCAL ROLE gf_fin_owner; '+old_fn+' RESET ROLE; '+select_desc(legacy,'partition_descriptor')+'ROLLBACK;'))
        require(legacy_desc==dict(planId=m.pid(legacy),childCount=2),'fixture histórico 010')
        sql(select_desc(legacy,'partition_descriptor'),error='P0001')
        sql("INSERT INTO gf_fin.partition_plan VALUES('W','REUSE-LEGACY',"+b.literal(legacy_desc['planId'])+','+b.jsonarg(legacy)+',2);')
        historical=durable('REUSE-LEGACY')
        r=load('test-financial-rls');r.cap.NAME=cap.NAME;r.setup_server();server_before=r.g.snapshot()
        s.install('022_partition_descriptor_reuse.sql')
        require(durable(p)==before and m.progress(mp)==before_progress and r.g.snapshot()==server_before,'migración alteró historia')
        sql(select_desc(legacy),error='P0001');require(durable('REUSE-LEGACY')==historical,'fila histórica alterada')
        require([select_command(q) for q in (q0,q1)]==old_commands,'selección difiere de 013')
        require(json.loads(sql(select_desc(mp)))==expected,'descriptor registrado difiere')
        r.acl(r.g.READER,r.READER|{'read_session_epoch'})
        r.acl(r.g.WRITER,r.WRITER|{'read_session_epoch','lock_session_epoch','reconcile_mutation','execute_operational','reconcile_operational'})
        r.acl(r.i.ADMIN,r.ADMIN)
        for role in ('fin_w','fin_r','c_auth',r.g.WRITER,r.g.READER,r.i.ADMIN):sql(select_desc(mp),role,'42501')
        require(sql("SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='gf_fin.partition_plan'::regclass;")=='t','RLS plan')
        # Plan representativo sobre el PK existente; no se fuerza un índice
        # ni se extrapola este fixture de pocas filas a producción.
        # gf_admin es superusuario del fixture: pg_has_role(session_user,...)
        # devuelve true aun tras SET ROLE. FORCE RLS exige contexto válido.
        # No deshabilitar RLS ni volver a superusuario para obtener un hit.
        owner="BEGIN; SET LOCAL ROLE gf_fin_owner; "
        def scope(w):
            return "SET LOCAL gf.fin_principal="+b.literal(r.g.principal('reader'))+"; SET LOCAL gf.fin_workspace="+b.literal(w)+"; "
        empty="SET LOCAL gf.fin_principal=''; SET LOCAL gf.fin_workspace=''; "
        require(sql(owner+"SELECT current_user='gf_fin_owner' AND session_user<>current_user AND gf_fin.is_runtime() AND row_security_active('gf_fin.partition_plan'::regclass); ROLLBACK;")=='t','contexto de sonda owner/runtime con FORCE RLS')
        predicate=" FROM gf_fin.partition_plan z WHERE z.workspace_id='W' AND z.project_id="+b.literal(p)+" AND z.plan_id="+b.literal(expected['planId'])+" AND z.manifest::text COLLATE \"C\"=("+b.jsonarg(mp)+")::text COLLATE \"C\";"
        counts={label:int(sql(owner+ctx+"SELECT count(*)"+predicate+" ROLLBACK;")) for label,ctx in (('empty',empty),('other',scope('W2')),('exact',scope('W')))}
        print('GF_PARTITION_LOOKUP_CONTEXT '+json.dumps(counts,separators=(',',':')),flush=True)
        require(counts==dict(empty=0,other=0,exact=1),'lookup RLS: '+str(counts))
        query="EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT z.plan_id,z.child_count"+predicate
        plan=json.loads(sql(owner+scope('W')+query+' ROLLBACK;'))
        print('GF_PARTITION_LOOKUP_PLAN '+json.dumps(plan,separators=(',',':')),flush=True)
        require(plan[0]['Plan']['Actual Rows']==1,'lookup exacto bajo RLS')
        print('PASS 022 1 migración sobre evidencia previa, selección exacta, ACL y RLS',flush=True)
        # Mismo material de digest, distinto objeto: clave extra o número en vez
        # de string. Ambas entradas producirían el mismo candidato no validado.
        extra=copy.deepcopy(mp);extra['extra']='x'
        numeric=copy.deepcopy(mp);numeric['lines'][0]['line']['amount']=1
        changed=copy.deepcopy(mp);changed['lines'][0]['line']['amount']='2'
        miss=copy.deepcopy(mp);miss['projectId']='REUSE-UNKNOWN'
        reversed_keys=dict(reversed(list(mp.items())))
        require(json.loads(sql(PROBE+scope('W')+select_desc(reversed_keys)+'ROLLBACK;'))==expected,'no reutilizó hit exacto bajo RLS')
        for bad in (extra,numeric,changed,miss,legacy):sql(PROBE+scope('W')+select_desc(bad)+'ROLLBACK;',error='P2222')
        for ctx in (empty,scope('W2')):sql(PROBE+ctx+select_desc(mp)+'ROLLBACK;',error='P2222')
        for ix,bad in enumerate((extra,numeric,changed)):
            m.reject(m.selection(bad,0,1),ids0)
            # changed puede ser un manifiesto estructuralmente válido; no se
            # admite su aplicación con los consentimientos del plan original.
            if ix<2:m.register(m.selection(bad,0,1),'auth','invalid-'+str(ix),'P0001')
        require(durable(p)==before,'alteración modificó persistencia')
        print('PASS 022 2 hit exacto sin descriptor; miss y colisiones de material no eluden validación',flush=True)
        # Nueva inscripción sobre plan ya persistido y consumo de evidencia vieja.
        ids1=m.evidence(q1,'new')
        m.reject(q0,ids1);m.reject(q0,ids0,role='outsider',error='42501')
        r.g.scoped('executor',m.stmt(q0,ids0),w='W2',error='42501')
        # Retirar y restituir el grant lógico del ejecutor; el plan no es un grant.
        before_revoke=durable(p)
        sql("DELETE FROM gf_fin.scope_grant WHERE workspace_id='W' AND login_name='fin_w' AND capability='Execute' AND actor_id='executor';")
        m.reject(q0,ids0,error='42501');require(durable(p)==before_revoke,'revocación modificó efectos')
        sql("INSERT INTO gf_fin.scope_grant(workspace_id,login_name,capability,actor_id) VALUES('W','fin_w','Execute','executor');")
        result=m.apply(q0,ids0);require(m.apply(q0,ids0)==result,'replay exacto')
        j.checkpoint(p,2,1,12);m.reject(q1,ids1)
        q1=s.with_head(q1,2);m.apply(q1,ids1);j.checkpoint(p,3,0,18)
        require(len(m.progress(mp)['applied'])==2,'progreso final')
        print('PASS 022 3 consentimiento anterior/nuevo, autoridad, scope, cabeza, replay y conservación',flush=True)
        p='REUSE-NEW';mp=fixture(p);split=s.manifest(p,['N00','N01','N02'],1)
        snapshot=durable(p);m.register(m.selection(split,2,1),'auth','split','P0001');require(durable(p)==snapshot and m.progress(split) is None,'grupo dividido registrado')
        omitted=s.manifest(p,['N00','N02'],1)
        m.register(m.selection(omitted,0,1),'auth','omitted','P0001')
        require(durable(p)==snapshot and m.progress(omitted) is None,'rollback de registro incompleto')
        require(json.loads(sql(select_desc(mp)))==json.loads(sql(select_desc(mp,'partition_descriptor'))),'miss válido difiere')
        q0,q1=s.selections(mp);ids0=m.evidence(q0,'fresh0');ids1=m.evidence(q1,'fresh1')
        m.apply(q1,ids1);m.apply(s.with_head(q0,2),ids0);j.checkpoint(p,3,0,18)
        print('PASS 022 4 primer registro, grupos conjuntos y ambos órdenes',flush=True)
    print('PASS 022 4/4 grupos SQL; no aceptación productiva',flush=True)

if __name__=='__main__':main()
