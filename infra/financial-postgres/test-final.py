#!/usr/bin/env python3
"""10C: integración y medición dirigidas; no vuelve a ejecutar 10A/10B.
No se conecta a gf_lab. El modo SQL usa logins de laboratorio y tiempo lógico.
"""
import concurrent.futures
import contextlib
import copy
import importlib.util
import json
import math
from pathlib import Path
import re
import hashlib
import secrets
import subprocess
import sys
import time
import uuid

sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('transitions',Path(__file__).with_name('test-transitions.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
cap=b.cap;require=cap.require;sql=cap.sql;call=cap.call;literal=cap.literal
cap.NAME='grantflow-fin10c-'+uuid.uuid4().hex
VOL=cap.NAME+'-data'

def ready():
    for _ in range(90):
        if cap.run(['docker','exec',cap.NAME,'pg_isready','-h','127.0.0.1','-U','gf_admin','-d',cap.DB],timeout=5).returncode==0:return
        time.sleep(1)
    raise RuntimeError('PostgreSQL no listo')

@contextlib.contextmanager
def isolated(perf=False,runtime=False):
    started=False;volume=False
    try:
        v=cap.run(['docker','volume','create',VOL]);require(v.returncode==0,'volumen aislado: '+v.stderr[:500]);volume=True
        args=['docker','run','-d','--pull=never','--network','none','--name',cap.NAME,'--mount',f'type=volume,source={VOL},target=/var/lib/postgresql/data','-e','POSTGRES_USER=gf_admin','-e','POSTGRES_DB='+cap.DB,'-e','POSTGRES_HOST_AUTH_METHOD=trust',cap.IMAGE]
        if runtime:
            args[args.index('none')]='bridge';args[args.index('POSTGRES_HOST_AUTH_METHOD=trust')]='POSTGRES_HOST_AUTH_METHOD=scram-sha-256';args[-1:-1]=['--publish','127.0.0.1::5432','-e','POSTGRES_PASSWORD='+secrets.token_hex(32)]
        if perf:args+=['-c','shared_preload_libraries=pg_stat_statements','-c','pg_stat_statements.track=all','-c','pg_stat_statements.track_utility=off']
        r=cap.run(args);require(r.returncode==0,'contenedor: '+r.stderr[:1000]);started=True;ready()
        print('PG_VERSION='+sql('SHOW server_version;'),flush=True)
        for f in ('001_capital.sql','002_transitions.sql','003_planning.sql','004_runtime.sql'):sql((ROOT/'infra/financial-postgres'/f).read_text())
        if perf:sql('CREATE EXTENSION pg_stat_statements;')
        sql("""CREATE ROLE fin_c LOGIN;CREATE ROLE fin_a LOGIN;CREATE ROLE fin_w LOGIN;CREATE ROLE fin_r LOGIN;CREATE ROLE outsider LOGIN;CREATE ROLE fin_other LOGIN;
GRANT gf_fin_config TO fin_c;GRANT gf_fin_attestor TO fin_a;GRANT gf_fin_writer TO fin_w,outsider,fin_other;GRANT gf_fin_reader TO fin_r,outsider;
INSERT INTO gf_fin.scope_grant VALUES ('W','fin_c','Configure','promoter'),('W','fin_a','Accredit','source'),('W','fin_w','Write','uni'),('W','fin_w','Execute','executor'),('W','fin_r','Read','workspace'),('W','fin_other','Execute','executor');"""+'\n'.join(f"CREATE ROLE {login} LOGIN;GRANT gf_fin_consenter TO {login};INSERT INTO gf_fin.scope_grant VALUES ('W','{login}','Consent',{literal(actor)});" for actor,login in b.ACTORS.items()))
        yield
    finally:
        if started:
            r=cap.run(['docker','rm','-f',cap.NAME]);require(r.returncode==0,'contenedor no eliminado')
        if volume:
            r=cap.run(['docker','volume','rm',VOL]);require(r.returncode==0,'volumen no eliminado')
        if started:print('PASS 10C contenedor y volumen descartables eliminados',flush=True)

def planning(project,role='fin_r',error=None):
    s=sql(f'SELECT gf_fin.read_planning(\'W\',{literal(project)});',role,error)
    return None if error else json.loads(s) if s else None

def prepared(project,selection=None,at=10,until=11,req='PREP'):
    # El planificador recibe JSON producido por SQL real, no una simulación de ese SQL.
    observation=planning(project);require(observation is not None,'observación ausente')
    req_obj=dict(workspaceId='W',projectId=project,requestId=req,executorId='executor',orderId=req,at=str(at),validUntil=str(until),selection=selection or [])
    source="""import {readFileSync} from 'node:fs';import {prepareFinancialAllocation} from './off-chain/application/financial-planning.mjs';
const {observation,request}=JSON.parse(readFileSync(0,'utf8'));request.at=BigInt(request.at);request.validUntil=BigInt(request.validUntil);
console.log(JSON.stringify(prepareFinancialAllocation(observation,request),(_,v)=>typeof v==='bigint'?String(v):v));"""
    r=cap.run(['node','--input-type=module','-e',source],json.dumps(dict(observation=observation,request=req_obj)))
    require(r.returncode==0,'proyección: '+r.stderr[:1000]);return json.loads(r.stdout)

def stmt(p,ids):return f'SELECT gf_fin.apply_transition({b.jsonarg(p)},{b.jsonarg(ids)});'
def prep_case(project,coverage='PARTIAL_ALLOWED',demand='100',limit='100'):
    def change(c):
        c['rate'].update(p='7',q='10',validUntil='100');c['needs'][0]['coverage']=coverage;c['needs'][0]['valuation']['amount']=demand;c['needs'][0]['authorization']['limit']=limit
    b.setup(project,change);b.funds(project,'I1',amount=20)

def ids_for(p):return [b.consent(p,a) for a in ('auth','uni')]

def integration():
    with isolated():
        prep_case('PLAN')
        planning('PLAN','outsider','42501');planning('PLAN','fin_w','42501')
        sql('SELECT * FROM gf_fin.need;', 'fin_r','42501')
        v=prepared('PLAN');require(v['status']=='PreparedFinancialProposal' and v['effectiveAuthorization'] is False and v['externalTransfer'] is False and v['plan']['recognizedTotal']=='98' and v['plan']['uncovered']=='2' and v['consentActors']==['auth','uni'],'plan exacto 100/7')
        p=v['command'];require(b.obs('PLAN')['capital']['disbursed']=='0','preparar no ejecuta');b.rejected(p,reason='consents')
        r=b.apply(p,ids_for(p));o=b.obs('PLAN');require(o['capital']['remaining']=='6' and o['terms']['needs'][0]['paid']=='98' and r['externalTransfer'] is False,'AE/GM/SQL no conformes')
        print('PASS 10C SQL 1 lectura autorizada, AE/GM y liquidación 100/7 real sin redondeo',flush=True)
        for case,coverage,demand,limit,want in [('FULL100','FULL_REQUIRED','100','100','SelectionInfeasible'),('FULL97','FULL_REQUIRED','98','97','SelectionInfeasible'),('FULL98','FULL_REQUIRED','98','98','PreparedFinancialProposal')]:
            prep_case(case,coverage,demand,limit);v=prepared(case,['N']);require(v['status']==want,'FULL_REQUIRED '+case)
            if want=='PreparedFinancialProposal':b.apply(v['command'],ids_for(v['command']));require(b.obs(case)['terms']['needs'][0]['paid']=='98','íntegra exacta')
            else:require(b.obs(case)['capital']['disbursed']=='0','inviable modificó capital')
        print('PASS 10C SQL 2 FULL_REQUIRED exacta y autorización insuficiente',flush=True)
        # Se propone sobre una cabeza, se aplica otra operación y la propuesta vieja falla.
        prep_case('STALE');v=prepared('STALE');p=v['command'];ids=ids_for(p)
        b.funds('STALE','I2',head=1,version=1,amount=1,at=1)
        b.rejected(p,ids,reason='head_time_phase');require(b.obs('STALE')['capital']['capital']=='21','CAS de propuesta')
        print('PASS 10C SQL 3 predecesor de planificación invalidado sin consumo',flush=True)
        # Dos comandos distintos preparados contra el mismo head, no simple replay idéntico.
        prep_case('RACE');p=prepared('RACE',req='race-a')['command'];q=prepared('RACE',req='race-b')['command'];pi,qi=ids_for(p),ids_for(q)
        def race(pair):
            x,ids=pair;r=cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-U','fin_w','-d',cap.DB],stmt(x,ids));return (x,r)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:out=list(pool.map(race,[(p,pi),(q,qi)]))
        good=[x for x,r in out if r.returncode==0];bad=[(x,r) for x,r in out if r.returncode!=0]
        require(len(good)==len(bad)==1 and re.search(r'ERROR:\s+P0001:\s+head_time_phase',bad[0][1].stderr),'carrera CAS')
        require(b.obs('RACE')['terms']['needs'][0]['paid']=='98' and b.durable_counts('RACE')=='1|2|2','efectos duplicados')
        print('PASS 10C SQL 4 dos órdenes diferentes concurrentes, un único efecto',flush=True)
        # Locks de fila: mientras una sesión sostiene el proyecto LOCKED, OTHER progresa.
        prep_case('LOCKED');prep_case('OTHER');lp=prepared('LOCKED')['command'];op=prepared('OTHER')['command'];li,oi=ids_for(lp),ids_for(op)
        proc=subprocess.Popen(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d',cap.DB],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        try:
            proc.stdin.write("BEGIN;SELECT 1 FROM gf_fin.project WHERE workspace_id='W' AND project_id='LOCKED' FOR UPDATE;\n");proc.stdin.flush()
            # psql imprime el resultado de la SELECT. El timeout del proceso se controla por select.
            import select
            require(select.select([proc.stdout],[],[],10)[0] and proc.stdout.readline().strip()=='1','lock no adquirido')
            b.apply(op,oi);sql("SET lock_timeout='250ms';"+stmt(lp,li),'fin_w','55P03');require(b.obs('OTHER')['capital']['disbursed']=='14','proyecto independiente bloqueado')
        finally:
            proc.stdin.close();proc.wait(timeout=10)
        require(proc.returncode==0 and b.obs('LOCKED')['capital']['disbursed']=='0','lock/rollback');b.apply(lp,li)
        print('PASS 10C SQL 5 lock de proyecto aislado, timeout sin efecto y salida explícita',flush=True)
        # Desconexión antes de COMMIT: EOF de psql con transacción abierta.
        prep_case('RECOVERY');p=prepared('RECOVERY',req='recover')['command'];ids=ids_for(p)
        before=b.obs('RECOVERY');counts=b.durable_counts('RECOVERY')
        r=cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','fin_w','-d',cap.DB],'BEGIN;'+stmt(p,ids)+'\n')
        require(r.returncode==0 and json.loads(r.stdout.strip())['status']=='Accounted','efecto antes de COMMIT');require(b.obs('RECOVERY')==before and b.durable_counts('RECOVERY')==counts and cap.receipt('W','RECOVERY',p['requestId']) is None,'rollback al desconectar')
        # COMMIT real con respuesta deliberadamente descartada por cliente de prueba.
        r=cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','fin_w','-d',cap.DB],'BEGIN;\n\\o /dev/null\n'+stmt(p,ids)+'\nCOMMIT;\n')
        require(r.returncode==0 and not r.stdout.strip(),'respuesta no descartada')
        require(cap.run(['docker','restart',cap.NAME],timeout=60).returncode==0,'reinicio');ready()
        receipt=cap.receipt('W','RECOVERY',p['requestId']);require(receipt and receipt['successor']=='2','acuse tras reinicio')
        require(cap.receipt('W','RECOVERY',p['requestId'],'fin_other') is None,'acuse cruzado')
        require(b.apply(p,ids)==receipt and b.obs('RECOVERY')['terms']['needs'][0]['paid']=='98' and b.durable_counts('RECOVERY')=='1|2|2','recuperación duplicó efecto')
        print('PASS 10C SQL 6 rollback por desconexión, COMMIT con respuesta descartada y reinicio durable',flush=True)
        # Retiro de compromiso cuyo saldo ya era cero no se infiere de los totales.
        b.setup('STATUS');b.funds('STATUS','I1',amount=5);b.execute(b.order('STATUS',1),['auth','uni']);a=planning('STATUS')['commitments'][0]
        require(a['remaining']=='0' and a['status']=='Live','saldo cero no equivale a retirado');b.execute(dict(b.command('STATUS','RetireCommitment',2,30),commitmentId='C'),[]);a=planning('STATUS')['commitments'][0]
        require(a['remaining']=='0' and a['status']=='Retired','estado retiro');require(planning('STATUS')['validUntil']=='100','vigencia proyecto')
        print('PASS 10C SQL 7 estado Live/Retired explícito aun con saldo cero',flush=True)
        print('PASS 10C SQL 7/7 grupos de integración dirigida',flush=True)

def perf_fixture(project,lines):
    opening=copy.deepcopy(b.V['opening']);config=copy.deepcopy(b.V['config']);opening['projectId']=config['projectId']=project;opening['totalLimit']='1000000';
    config['categories'][0]['limit']='1000000';n=copy.deepcopy(config['needs'][0]);rel=copy.deepcopy(config['relations'][0]);config['needs']=[];config['relations']=[]
    for i in range(lines):
        x=copy.deepcopy(n);x['needId']=f'N{i}';x['valuation'].update(evidenceId=f'V{i}',amount='1000000');x['authorization'].update(evidenceId=f'U{i}',valuationEvidenceId=f'V{i}',limit='1000000');config['needs'].append(x);config['relations'].append(dict(rel,needId=f'N{i}',limit='1000000'))
    config['bases'][0]['amount']='2000000';config['rules'][1]['formula']['cap']='1000000'
    call('open_capital_project',opening,'fin_c');call('configure_terms',config,'fin_c');b.funds(project,'I1',amount=10000)

def perf_order(project,lines,i):
    p=b.order(project,i+1,1,version=i+1,order_id=f'PERF-{i}');p['requestId']=f'perf-{i}';l=p['lines'][0];p['lines']=[dict(l,needId=f'N{j}',valuationEvidenceId=f'V{j}',authorizationEvidenceId=f'U{j}') for j in range(lines)];return p

def percentile(xs,q):return sorted(xs)[math.ceil(len(xs)*q)-1]
def stats_case(project,n):
    perf_fixture(project,n);p=perf_order(project,n,0);ids=ids_for(p)
    sql('SELECT pg_stat_statements_reset();');b.apply(p,ids)
    raw=sql("""SELECT coalesce(jsonb_agg(jsonb_build_object('query',query,'calls',calls,'rows',rows,'hits',shared_blks_hit,'reads',shared_blks_read,'totalMs',total_exec_time) ORDER BY query),'[]'::jsonb) FROM pg_stat_statements WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database()) AND NOT toplevel;""")
    rows=json.loads(raw);require(rows and all(r['calls']>0 for r in rows),'estadísticas internas vacías')
    print('10C_SQL_STATS '+json.dumps(dict(lines=n,nestedCalls=sum(x['calls'] for x in rows),reportedRows=sum(x['rows'] for x in rows),statements=rows),ensure_ascii=False,separators=(',',':')),flush=True)

def latency_case(project,n,count=100):
    perf_fixture(project,n)
    batch=[]
    for i in range(count):
        p=perf_order(project,n,i);ids=[]
        for actor in ('auth','uni'):
            eid=f'cons-perf-{i}-{actor}';ids.append(eid);cons=dict(actorId=actor,evidenceId=eid,validFrom='0',validUntil='100',command=p)
            batch.extend([f'SET SESSION AUTHORIZATION {b.ACTORS[actor]};',f'SELECT gf_fin.register_consent({b.jsonarg(cons)});','RESET SESSION AUTHORIZATION;'])
        batch.extend(['SET SESSION AUTHORIZATION fin_w;',f'\\echo GF_SAMPLE {i}','\\timing on',stmt(p,ids),'\\timing off','RESET SESSION AUTHORIZATION;'])
    r=cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d',cap.DB],'\n'.join(batch)+'\n',timeout=240)
    require(r.returncode==0,'campaña latencia: '+r.stderr[:2000])
    samples=[];current=None;result=None
    for line in r.stdout.splitlines():
        if line.startswith('GF_SAMPLE '):require(current is None,'muestra incompleta');current=int(line.split()[1]);result=None
        elif current is not None and line.startswith('{'):result=json.loads(line)
        elif current is not None and line.startswith('Time: '):
            m=re.match(r'Time: ([0-9.]+) ms',line);require(m is not None and result is not None and result['status']=='Accounted' and result['successor']==str(current+2),'muestra SQL inválida');samples.append(float(m[1]));current=None
    require(current is None and len(samples)==count and all(math.isfinite(x) and x>=0 for x in samples),'cantidad de muestras')
    o=b.obs(project);require(o['capital']['disbursed']==str(count*n) and o['terms']['orderCount']==count,'campaña no dejó efectos esperados')
    print('10C_LATENCY '+json.dumps(dict(lines=n,n=count,unit='ms',scope='psql autocommit; no incluye consentimiento/planificación',p50=percentile(samples,.5),p95=percentile(samples,.95),p99=percentile(samples,.99),max=max(samples),samples=samples),separators=(',',':')),flush=True)

def performance():
    with isolated(perf=True):
        for n in (1,16):stats_case('STATS-'+str(n),n);latency_case('LAT-'+str(n),n)
        # Plan de consulta sobre una clave en datos operativos de la campaña.
        for q in ["SELECT * FROM gf_fin.receipt WHERE workspace_id='W' AND project_id='LAT-16' AND login_name='fin_w' AND request_id='perf-99'", "SELECT * FROM gf_fin.commitment WHERE workspace_id='W' AND project_id='LAT-16' AND commitment_id='C'", "SELECT * FROM gf_fin.need_limit WHERE workspace_id='W' AND project_id='LAT-16' AND agreement_id='A' AND need_id='N15'"]:
            plan=json.loads(sql('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) '+q+';'));require(plan[0]['Plan']['Actual Rows']==1,'clave no única');print('10C_PLAN '+json.dumps(dict(query=q,plan=plan),separators=(',',':')),flush=True)
        print('PASS 10C PERF 200 muestras, dos perfiles de líneas, estadísticas internas y tres planes',flush=True)

def identity():
    with isolated(runtime=True):
        reader_password=secrets.token_hex(32);writer_password=secrets.token_hex(32)
        sql("CREATE ROLE fin_shared_reader LOGIN PASSWORD "+literal(reader_password)+";CREATE ROLE fin_shared_writer LOGIN PASSWORD "+literal(writer_password)+";GRANT gf_fin_runtime_reader TO fin_shared_reader;GRANT gf_fin_runtime_writer TO fin_shared_writer;")
        issuer='https://financial-lab.example.test'
        def principal(sub):return 'iss-v1:'+hashlib.sha256(json.dumps([issuer,sub],separators=(',',':')).encode()).hexdigest()
        grants=[('cfg','Configure','promoter'),('source','Accredit','source'),('uni','Write','uni'),('uni','Consent','uni'),('executor','Execute','executor'),('other','Execute','executor'),('auth','Consent','auth'),('reader','Read','workspace')]
        sql('INSERT INTO gf_fin.scope_grant VALUES '+','.join('('+','.join(map(literal,('W',principal(sub),capability,actor)))+')' for sub,capability,actor in grants)+';')
        r=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(r.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',r.stdout.strip()) is not None,'publicación loopback inesperada')
        port=int(r.stdout.strip().split(':')[-1]);data=json.dumps(dict(port=port,database=cap.DB,readerPassword=reader_password,writerPassword=writer_password))
        r=cap.run(['node','off-chain/persistence-postgres/tests/gf10c-financial-runtime.mjs'],data,timeout=120)
        # No imprimir configuración, conexión ni secretos del servidor.
        print(r.stdout,end='',flush=True);require(r.returncode==0,'integración identidad: '+r.stderr.replace(reader_password,'[REDACTED]').replace(writer_password,'[REDACTED]')[:1500])
        sql("SELECT gf_fin.read_planning('W','SERVER');",'fin_r','42501')
        print('PASS 10C ID modo lógico no puede acceder al proyecto de reloj servidor',flush=True)

if __name__=='__main__':
    if len(sys.argv)!=2 or sys.argv[1] not in ('integration','identity','performance'):raise SystemExit('usage: test-final.py integration|identity|performance')
    {'integration':integration,'identity':identity,'performance':performance}[sys.argv[1]]()
