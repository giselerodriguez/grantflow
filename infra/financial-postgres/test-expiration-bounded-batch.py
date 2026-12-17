#!/usr/bin/env python3
"""023: seguridad y comparación dirigida del lote de expiración (PostgreSQL real).
Sin red externa, sin DSN, sin ejecutar suites históricas. SQL directo, no benchmark HTTP.
"""
import argparse
import importlib.util
import json
from pathlib import Path
import re
import sys
import time
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('operational',Path(__file__).with_name('test-operational-receipts.py'))
o=importlib.util.module_from_spec(spec);spec.loader.exec_module(o)
r,i,g,f,b,cap,sql,require,ROOT=o.r,o.i,o.g,o.f,o.b,o.cap,o.sql,o.require,o.ROOT
MIG=ROOT/'infra/financial-postgres'
CMD=dict(workspaceId='W',projectId=g.PROJECT,executorId='executor')

def emit(tag,value):print(tag+' '+json.dumps(value,separators=(',',':')),flush=True)

def install(n):sql(next(MIG.glob(f'{n:03d}_*.sql')).read_text())

def snapshot():
    # Historial exacto incluido; no usar contador como oráculo de ausencia.
    tables=('project','consent','version_evidence','transition','receipt','operational_receipt','commitment','need','agreement')
    return {t:json.loads(sql(f"SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY to_jsonb(z)::text COLLATE \"C\"),'[]'::jsonb) FROM gf_fin.{t} z WHERE workspace_id='W' AND project_id={b.literal(g.PROJECT)};")) for t in tables}

def usage():
    return json.loads(sql(f"SELECT jsonb_build_object('pending',p.pending_consent_count,'protected',p.protected_pending_count,'actual',(SELECT count(*) FROM gf_fin.consent c WHERE c.workspace_id=p.workspace_id AND c.project_id=p.project_id AND c.used_at IS NULL AND c.retired_reason IS NULL),'actualProtected',(SELECT count(*) FROM gf_fin.consent c WHERE c.workspace_id=p.workspace_id AND c.project_id=p.project_id AND c.used_at IS NULL AND c.retired_reason IS NULL AND c.protected_slot IS NOT NULL)) FROM gf_fin.project p WHERE workspace_id='W' AND project_id={b.literal(g.PROJECT)};"))

def expect(pending,protected=0):require(usage()==dict(pending=pending,protected=protected,actual=pending,actualProtected=protected),'contadores y filas reales')

def result(n,pending):return dict(status='ExpiredBatch',expired=n,pending=pending,externalTransfer=False)

def expire(n,error=None,subject='executor',w='W'):
    return o.run(subject,n,'expireConsents',{**CMD,'workspaceId':w},w=w,error=error)

def reconcile(n):return o.recover('executor',n,'expireConsents',CMD)

def private(n):return json.loads(sql('SELECT result FROM gf_fin.operational_receipt WHERE workspace_id=\'W\' AND principal_id='+b.literal(g.principal('executor'))+' AND operation_id='+b.literal(o.key(n))+';'))

def payload(command,eid,until,actor='val'):
    return dict(actorId=actor,evidenceId=eid,validFrom=command['at'],validUntil=str(until),command=command)

def register_many(command,until,n):
    q="SELECT count(*) FROM (SELECT gf_fin.register_consent("+b.jsonarg(payload(command,'unused',until))+"||jsonb_build_object('evidenceId','B-'||lpad(n::text,3,'0'))) FROM generate_series(1,"+str(n)+") n) z;"
    require(g.scoped('valuer',q)==n,'registro lote real')

def wait_for(cutoff):
    deadline=time.monotonic()+60
    while g.now()<cutoff:
        require(time.monotonic()<deadline,'reloj de laboratorio');time.sleep(.2)

def unit():
    r.setup_server(); i.issue('cfg','Consent','promoter')
    # Evidencia consumida y cancelada no debe convertirse en vencida.
    p=g.valuation(2,0);g.register(p,'USED');require(g.apply(p,'USED')['successor']=='1','consumo previo real')
    p=g.valuation(3,1);cutoff=g.now()+30000
    register_many(p,cutoff,257)
    r.scoped_call('valuer','register_consent',payload(p,'CANCELLED',cutoff))
    r.scoped_call('valuer','cancel_consent',dict(workspaceId='W',projectId=g.PROJECT,actorId='val',evidenceId='CANCELLED'))
    r.scoped_call('valuer','register_consent',payload(p,'FUTURE',cutoff+300000))
    close=b.command(g.PROJECT,'BeginClosing',1,g.now());close['at']=str(close['at'])
    r.scoped_call('cfg','register_consent',payload(close,'A-PROTECTED',cutoff,'promoter'))
    expect(259,1);require(g.now()<cutoff,'fixture venció durante preparación')
    # Migración sobre estado durable y permisos efectivos, no reescribir historia.
    before=snapshot()
    meta="SELECT jsonb_build_array(proowner,proacl::text,prosecdef,provolatile,proconfig) FROM pg_proc WHERE oid='gf_fin.expire_consents_detail(jsonb)'::regprocedure;"
    perms=sql(meta);install(23)
    require(snapshot()==before and sql(meta)==perms,'migración alteró estado o ACL')
    r.acl(g.READER,r.READER|{'read_session_epoch'});r.acl(g.WRITER,r.WRITER|{'read_session_epoch','lock_session_epoch','reconcile_mutation','execute_operational','reconcile_operational'});r.acl(i.ADMIN,r.ADMIN)
    for role in (g.WRITER,g.READER,i.ADMIN):sql('SELECT gf_fin.expire_consents_detail('+b.jsonarg(CMD)+');',role,'42501')
    sql(o.statement('execute_operational',90,'expireConsents',CMD),g.WRITER,'42501')
    expire(91,error='42501',subject='outsider')
    g.scoped('executor',o.statement('execute_operational',92,'expireConsents',CMD),w='W2',error='42501')
    require(snapshot()==before,'rechazo cambió evidencia')
    wire=g.scoped('reader',"SELECT jsonb_build_object('native',gf_fin.read_planning('W','B1-SERVER'),'wire',gf_fin.read_planning('W','B1-SERVER')::text);",role=g.READER)
    require(isinstance(wire['wire'],str) and json.loads(wire['wire'])==wire['native'],'observación textual de PostgreSQL distinta')
    print('PASS 023 1 migración, ACL, scope, autoridad, observación textual y estado previo',flush=True)
    wait_for(cutoff)
    # Lote real, rollback conocido antes de confirmar. Debe conservar identidad y contadores.
    stmt=o.statement('execute_operational',1,'expireConsents',CMD)
    rolled=json.loads(sql(g.scoped_stmt('executor',stmt).rsplit('COMMIT;',1)[0]+'ROLLBACK;',g.WRITER))
    require(rolled==result(256,3) and snapshot()==before and reconcile(1)==o.ABSENT,'rollback no atómico')
    # Carrera de duplicado: se observa el bloqueo; no se consume el segundo lote.
    expr=stmt.removeprefix('SELECT ').removesuffix(';')
    held=g.scoped_stmt('executor','DO $$ BEGIN PERFORM '+expr+'; END $$;').rsplit('COMMIT;',1)[0]
    app='gf-expire-023-duplicate';other=g.scoped_stmt('executor',stmt,app=app)
    raced=i.hold_then_race(g.WRITER,held,g.WRITER,other,app)
    require(raced.returncode!=0 and re.search(r'ERROR:\s+P0001:\s+operational_identity_used',raced.stderr),'duplicado concurrente')
    require(reconcile(1)==o.confirmed(result(256,3)),'recibo primer lote')
    one=private(1);require(one['expiredEvidenceIds']==['A-PROTECTED']+['B-'+str(k).zfill(3) for k in range(1,256)],'identidades exactas primer lote');expect(3)
    require(expire(2)==result(2,1) and reconcile(2)==o.confirmed(result(2,1)),'segundo lote');require(private(2)['expiredEvidenceIds']==['B-256','B-257'],'identidades remanentes');expect(1)
    require(reconcile(1)==o.confirmed(result(256,3)),'recibo histórico recalculado')
    print('PASS 023 2 lote 256+2, protegido, rollback, duplicado bloqueado y recibos exactos',flush=True)
    before_empty=snapshot();require(expire(3)==result(0,1) and private(3)['expiredEvidenceIds']==[],'pendiente futuro no elegible');expect(1)
    require(r.scoped_call('executor','expire_consents',CMD)==result(0,1),'respuesta histórica')
    after_empty=snapshot();require(all(before_empty[k]==after_empty[k] for k in before_empty if k!='operational_receipt'),'vacío alteró estado financiero')
    statuses=json.loads(sql("SELECT jsonb_object_agg(evidence_id,jsonb_build_array(retired_reason,used_at IS NOT NULL)) FROM gf_fin.consent WHERE workspace_id='W' AND project_id="+b.literal(g.PROJECT)+" AND evidence_id IN ('USED','CANCELLED','FUTURE');"))
    require(statuses=={'USED':[None,True],'CANCELLED':['Cancelled',False],'FUTURE':[None,False]},'estado no elegible')
    i.admin('revoke_grant',g.principal('executor'),'W','Execute','executor');expire(4,error='42501');require(reconcile(4)==o.ABSENT,'revocación dejó reserva')
    require(reconcile(1)==o.confirmed(result(256,3)),'consulta propia tras revocación')
    print('PASS 023 3 vacío, futuro, consumido/cancelado, respuesta histórica y revocación',flush=True)


def grow(start,stop):
    # Registro/cancelación por puertos SQL reales, un lote de 128 por transacción;
    # no inyecta filas ni modifica contadores. No modela tráfico HTTP.
    for lo in range(start,stop,128):
        hi=min(lo+128,stop);p=g.valuation(2,0)
        val=payload(p,'unused',g.now()+120000)
        cancel=dict(workspaceId='W',projectId=g.PROJECT,actorId='val',evidenceId='unused')
        command=f'''DO $grow$ DECLARE n integer; eid text; a jsonb; BEGIN
          FOR n IN {lo+1}..{hi} LOOP
           eid:='H-'||lpad(n::text,5,'0');
           a:=gf_fin.register_consent({b.jsonarg(val)}||jsonb_build_object('evidenceId',eid));
           IF a->>'status'<>'Consented' THEN RAISE EXCEPTION 'grow_register';END IF;
           a:=gf_fin.cancel_consent({b.jsonarg(cancel)}||jsonb_build_object('evidenceId',eid));
           IF a->>'status'<>'Cancelled' THEN RAISE EXCEPTION 'grow_cancel';END IF;
          END LOOP;
        END $grow$;'''
        g.scoped('valuer',command)
    expect(0)
    require(int(sql("SELECT count(*) FROM gf_fin.consent WHERE workspace_id='W' AND project_id="+b.literal(g.PROJECT)+" AND retired_reason='Cancelled';"))==stop,'historia real')


def plan_probe(n,variant,phase):
    # EXPLAIN del SQL de selección y, para baseline, del CTE completo. Misma
    # semántica de cutoff y FORCE RLS; literales, no plan cacheado de PL/pgSQL.
    cutoff=g.now()
    where="z.workspace_id='W'::gf_fin.ident AND z.project_id="+b.literal(g.PROJECT)+"::gf_fin.ident AND z.used_at IS NULL AND z.retired_reason IS NULL AND z.valid_until<="+str(cutoff)+"::gf_fin.u64"
    selection='SELECT z.evidence_id FROM gf_fin.consent z WHERE '+where+' ORDER BY z.valid_until,z.evidence_id LIMIT 256'
    owner="BEGIN; SET LOCAL ROLE gf_fin_owner; SET LOCAL gf.fin_principal="+b.literal(g.principal('executor'))+"; SET LOCAL gf.fin_workspace='W'; "
    require(sql(owner+"SELECT row_security_active('gf_fin.consent'::regclass) AND gf_fin.is_runtime(); ROLLBACK;")=='t','sonda sin FORCE RLS')
    q={'selection':selection}
    if variant=='baseline':q['cte']='WITH batch AS ('+selection+"), retired AS (UPDATE gf_fin.consent z SET retired_reason='Expired',retired_at="+str(cutoff)+"::gf_fin.u64 FROM batch b WHERE z.workspace_id='W'::gf_fin.ident AND z.project_id="+b.literal(g.PROJECT)+"::gf_fin.ident AND z.evidence_id=b.evidence_id RETURNING z.protected_slot,z.evidence_id) SELECT count(*),count(protected_slot),coalesce(jsonb_agg(evidence_id ORDER BY evidence_id),'[]'::jsonb) FROM retired"
    for k,statement in q.items():
        plan=json.loads(sql(owner+'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) '+statement+'; ROLLBACK;'))
        emit('GF_EXPIRATION_PLAN',dict(history=n,variant=variant,phase=phase,kind=k,plan=plan))


def measured(n,variant,phase):
    # Mismo backend psql, DISCARD ALL antes de cada transacción y 50 UUID
    # independientes. Se mide SQL, no el arranque de psql ni percentiles HTTP.
    epoch=sql('SELECT session_epoch FROM gf_fin.institutional_principal WHERE principal_id='+b.literal(g.principal('executor'))+';')
    require(re.fullmatch(r'[1-9][0-9]*',epoch) is not None,'epoch')
    statements=[]
    for k in range(50):
        ident=100000+n*100+(0 if phase=='as-loaded' else 50)+k
        command=o.statement('execute_operational',ident,'expireConsents',CMD)
        statements.append("DISCARD ALL;\n"+g.scoped_stmt('executor',"DO $$ BEGIN PERFORM gf_fin.lock_session_epoch("+b.literal(epoch)+"); END $$; "+command))
    sql('SELECT public.pg_stat_statements_reset();')
    out=sql('\n'.join(statements),g.WRITER).splitlines()
    require(len(out)==50 and all(json.loads(x)==result(0,0) for x in out),'oráculo lote vacío')
    rows=json.loads(sql("""SELECT coalesce(jsonb_agg(jsonb_build_object('top',toplevel,'query',query,'calls',calls,'hits',shared_blks_hit,'reads',shared_blks_read,'rows',rows,'execMs',total_exec_time) ORDER BY total_exec_time DESC),'[]'::jsonb) FROM public.pg_stat_statements WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database()) AND query NOT LIKE 'SELECT public.pg_stat_statements_reset%';"""))
    require(sql('SELECT dealloc FROM public.pg_stat_statements_info;')=='0','estadísticas truncadas')
    relevant=[x for x in rows if not x['top'] and ('WITH batch AS (SELECT z.evidence_id' in x['query'] or 'SELECT array_agg(q.evidence_id)' in x['query'] or 'WITH retired AS (UPDATE gf_fin.consent' in x['query'])]
    require(sum(x['calls'] for x in relevant)==50,'camino SQL de expiración no acreditado')
    if variant=='optimized':require(all('WITH retired AS' not in x['query'] for x in relevant),'UPDATE ejecutado con lote vacío')
    top=[x for x in rows if x['top'] and x['query'].startswith('SELECT gf_fin.execute_operational(')]
    require(sum(x['calls'] for x in top)==50,'cobertura puerto')
    emit('GF_EXPIRATION_MEASURE',dict(history=n,variant=variant,phase=phase,operations=50,top=top,nested=relevant))
    expect(0)


def benchmark(variant):
    if variant=='optimized':install(23)
    r.setup_server();last=0
    for n in (0,512,2048):
        grow(last,n);last=n
        # Capturar ejecución real ANTES de la sonda: EXPLAIN calienta buffers.
        measured(n,variant,'as-loaded');plan_probe(n,variant,'as-loaded')
        sql('ANALYZE gf_fin.consent; ANALYZE gf_fin.project;')
        measured(n,variant,'after-analyze');plan_probe(n,variant,'after-analyze')
    require(sql('SELECT deadlocks FROM pg_stat_database WHERE datname=current_database();')=='0','deadlocks')
    print('PASS 023 benchmark '+variant+' 6 fases SQL dirigidas; sin SLO HTTP',flush=True)


def main():
    parser=argparse.ArgumentParser();parser.add_argument('mode',choices=('unit','baseline','optimized'));args=parser.parse_args()
    with f.isolated(perf=args.mode!='unit'):
        for n in range(5,23):install(n)
        if args.mode=='unit':unit()
        else:benchmark(args.mode)
    if args.mode=='unit':print('PASS 023 3/3 grupos SQL; no aceptación productiva',flush=True)

if __name__=='__main__':main()
