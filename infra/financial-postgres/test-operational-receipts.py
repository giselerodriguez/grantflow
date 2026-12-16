#!/usr/bin/env python3
"""021: siete operaciones, lote real 256+1, rollback, carrera e integración HTTP/pg."""
import copy
import importlib.util
import json
from pathlib import Path
import re
import secrets
import select
import subprocess
import sys
import time
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('reconciliation',Path(__file__).with_name('test-mutation-reconciliation.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
s,r,i,g,f,b,cap,sql,require,ROOT=m.s,m.r,m.i,m.g,m.f,m.b,m.cap,m.sql,m.require,m.ROOT
ABSENT={'status':'NotObserved'}
CONFLICT={'status':'Conflict'}

def key(n):return '00000000-0000-4000-8000-'+str(n).zfill(12)
def statement(fn,n,k,p,w='W'):
    assert fn in ('execute_operational','reconcile_operational')
    return 'SELECT gf_fin.'+fn+'('+','.join([b.literal(w),b.literal(key(n))+'::uuid',b.literal(k),b.jsonarg(p)])+');'
def run(subject,n,k,p,w='W',error=None,role=g.WRITER):
    return g.scoped(subject,statement('execute_operational',n,k,p,w),w=w,error=error,role=role)
def recover(subject,n,k,p,w='W',error=None,role=g.WRITER):
    return g.scoped(subject,statement('reconcile_operational',n,k,p,w),w=w,error=error,role=role)
def confirmed(result):return {'status':'Confirmed','receipt':result}
def record_count():return int(sql('SELECT count(*) FROM gf_fin.operational_receipt;'))
def apply_check(subject,n,k,p):
    require(recover(subject,n,k,p)==ABSENT,'ausencia inicial '+k)
    result=run(subject,n,k,p);require(recover(subject,n,k,p)==confirmed(result),'resultado exacto '+k)
    run(subject,n,k,p,error='P0001');require(recover(subject,n,k,p)==confirmed(result),'repetición alteró '+k)
    return result

def held_rollback(n,p):
    held=subprocess.Popen(i.psql_cmd(g.WRITER),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
    try:
        stmt=statement('execute_operational',n,'expireConsents',p,'W2').removeprefix('SELECT ').removesuffix(';')
        body=g.scoped_stmt('executor','DO $$ BEGIN PERFORM '+stmt+'; END $$;',w='W2').rsplit('COMMIT;',1)[0]
        held.stdin.write(body+"\nSELECT 'LOCKED';\n");held.stdin.flush()
        require(bool(select.select([held.stdout],[],[],10)[0]) and held.stdout.readline().strip()=='LOCKED','reserva no alcanzada')
        require(recover('executor',n,'expireConsents',p,'W2')==ABSENT,'resultado no confirmado visible')
        held.stdin.write('ROLLBACK;\n');held.stdin.flush();held.stdin.close();held.wait(timeout=10)
        require(held.returncode==0,'rollback '+held.stderr.read()[:500])
    finally:
        if not held.stdin.closed:held.stdin.close()
        if held.poll() is None:
            try:held.wait(timeout=5)
            except subprocess.TimeoutExpired:held.kill();held.wait()
        held.stdout.close();held.stderr.close()

def main():
    with f.isolated(runtime=True):
        for n in range(5,21):sql(next((ROOT/'infra/financial-postgres').glob(f'{n:03d}_*.sql')).read_text())
        r.setup_server();before=g.snapshot()
        sql((ROOT/'infra/financial-postgres/021_operational_receipts.sql').read_text())
        require(g.snapshot()==before and record_count()==0,'migración cambió historia o inventó recibos')
        require(sql("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND c.relkind IN ('r','p') AND c.relrowsecurity AND c.relforcerowsecurity;")=='33','RLS inventario')
        r.acl(g.READER,r.READER|{'read_session_epoch'});r.acl(g.WRITER,r.WRITER|{'read_session_epoch','lock_session_epoch','reconcile_mutation','execute_operational','reconcile_operational'});r.acl(i.ADMIN,r.ADMIN)
        for role in (g.READER,g.WRITER,i.ADMIN):sql('SELECT * FROM gf_fin.operational_receipt;',role,'42501')
        sql("SELECT gf_fin.expire_consents_detail('{}'::jsonb);",g.WRITER,'42501')
        sql(statement('execute_operational',99,'expireConsents',{},'W'),g.WRITER,'42501')
        sql(statement('execute_operational',99,'expireConsents',{},'W'),'fin_w','42501')
        # La respuesta histórica sigue teniendo exactamente sus cuatro campos.
        old=r.scoped_call('executor','expire_consents',dict(workspaceId='W2',projectId=g.PROJECT,executorId='executor'),'W2')
        require(old==dict(status='ExpiredBatch',expired=0,pending=0,externalTransfer=False) and record_count()==0,'respuesta histórica alterada')
        print('PASS 12B.2 operativo SQL 1 migración aditiva, 33 RLS, ACL exactas y respuesta histórica',flush=True)
        for sub,perm,actor in [('cfg','Accredit','source'),('cfg','OwnReceipt','workspace'),('valuer','OwnReceipt','workspace'),('outsider','OwnReceipt','workspace')]:i.issue(sub,perm,actor)
        project='OP-PART';v=cap.run(['node','--input-type=module','-e',"import {postgresPartitionVector} from './off-chain/conformance/partition-vector.mjs';console.log(JSON.stringify(postgresPartitionVector(),(_,v)=>typeof v==='bigint'?String(v):v));"])
        require(v.returncode==0,'vector partición');v=g.shift(json.loads(v.stdout),g.now()-1000)
        for obj in (v['opening'],v['config']):obj['projectId']=project
        opening,config=v['opening'],v['config']
        # Rechazo original no deja reserva. El mismo UUID puede emplearse tras
        # rollback CONOCIDO, no por interpretación automática de NotObserved.
        n0=record_count();run('cfg',1,'openProject',{**opening,'openerId':'unknown'},error='42501');require(record_count()==n0,'reserva sobrevivió a rechazo')
        require(apply_check('cfg',1,'openProject',opening)['status']=='Configured','apertura');require(apply_check('cfg',2,'configureTerms',config)['status']=='Configured','términos')
        require(recover('cfg',1,'openProject',{**opening,'totalLimit':'1'})==CONFLICT,'huella de apertura')
        require(recover('cfg',1,'openProject',dict(reversed(list(opening.items()))))['status']=='Confirmed','orden de campos JSON')
        require(recover('cfg',1,'configureTerms',config)==CONFLICT,'acción distinta con mismo UUID')
        i.admin('revoke_grant',g.principal('cfg'),'W','Configure','promoter');run('cfg',1,'openProject',opening,error='42501');require(recover('cfg',1,'openProject',opening)['status']=='Confirmed','consulta propia separada');i.issue('cfg','Configure','promoter')
        require(recover('outsider',1,'openProject',opening)==ABSENT,'otro principal');recover('cfg',1,'openProject',opening,'W2',error='42501')
        for sub in ('funder','approver'):i.principal(sub);i.member(sub)
        for sub,perm,actor in [('funder','Write','uni'),('approver','Consent','auth'),('approver','OwnReceipt','workspace')]:i.issue(sub,perm,actor)
        for idx,c in enumerate(('C','D')):
            at=g.now();eid='OP-I-'+c;proof=cap.proof(eid,10,p=project,i=c,ref=eid,at=at);proof['assetId']=opening['assetId'];require(apply_check('cfg',3+idx,'accreditIncome',proof)['status']=='Accredited','acreditación')
            at=g.now();income=cap.command(eid,head=idx,amount=10,p=project,i=c,at=at);income.update(validFrom=str(at),validUntil=str(at+300000));r.scoped_call('funder','apply_income',income)
        at=g.now();needs={x['needId']:x for x in config['needs']};lines=[]
        for idx,(c,n) in enumerate((('C','N'),('D','E'))):
            z=needs[n];lines.append(dict(partition=str(idx),line=dict(commitmentId=c,needId=n,recipientId=z['recipientId'],amount='5',recognizedQuanta='30',commitmentVersion='1',agreementVersion='1',agreementEvidenceId=opening['agreementEvidenceId'],valuationVersion=z['valuation']['version'],valuationEvidenceId=z['valuation']['evidenceId'],authorizationVersion=z['authorization']['version'],authorizationEvidenceId=z['authorization']['evidenceId'])))
        manifest=dict(profile='dual-adaptive/v2',scopeId='W',projectId=project,unitId=opening['unitId'],assetId=opening['assetId'],at=str(at),validUntil=str(at+60000),rateVersion=config['rate']['version'],rateEvidenceId=config['rate']['evidenceId'],atomicity='Partitionable',lines=lines)
        sel=dict(manifest=manifest,index='0',expectedHead='2',executorId='executor')
        part=dict(actorId='auth',evidenceId='OP-P-AUTH',validFrom=str(at),validUntil=str(at+60000),selection=sel)
        require(apply_check('approver',5,'registerPartitionConsent',part)['status']=='Consented','partición');require(recover('approver',5,'registerPartitionConsent',{**part,'selection':{**sel,'index':'1'}})==CONFLICT,'partición distinta')
        p=g.valuation(2,0);consent=dict(actorId='val',evidenceId='OP-C',validFrom=p['at'],validUntil=p['after']['validUntil'],command=p)
        registered=apply_check('valuer',6,'registerConsent',consent);cancel=dict(workspaceId='W',projectId=g.PROJECT,actorId='val',evidenceId='OP-C')
        require(apply_check('valuer',7,'cancelConsent',cancel)['status']=='Cancelled','retiro');require(recover('valuer',6,'registerConsent',consent)==confirmed(registered),'registro histórico tras retiro')
        i.admin('revoke_grant',g.principal('valuer'),'W','OwnReceipt','workspace');recover('valuer',6,'registerConsent',consent,error='42501');i.issue('valuer','OwnReceipt','workspace');require(recover('valuer',6,'registerConsent',consent)==confirmed(registered),'reotorgamiento consulta propia')
        require(sql("SELECT count(*) FROM gf_fin.operational_receipt WHERE result IS NULL;")=='0','reserva incompleta confirmada')
        print('PASS 12B.2 operativo SQL 2 seis acciones, huella canónica, aislamiento, retiro y permisos',flush=True)
        # Lote de 257 consentimientos reales (no contadores inyectados), registro
        # de fixture histórico; se espera vencimiento real con margen acotado.
        p=g.valuation(2,0);cutoff=g.now()+12000;payload=dict(actorId='val',evidenceId='unused',validFrom=p['at'],validUntil=str(cutoff),command=p)
        q="SELECT count(*) FROM (SELECT gf_fin.register_consent("+b.jsonarg(payload)+"||jsonb_build_object('evidenceId','OP-B-'||lpad(n::text,3,'0'))) FROM generate_series(1,257) n) z;"
        require(g.scoped('valuer',q)==257,'alta real del lote')
        deadline=time.monotonic()+20
        while g.now()<cutoff:
            require(time.monotonic()<deadline,'reloj no avanzó');time.sleep(.2)
        exp=dict(workspaceId='W',projectId=g.PROJECT,executorId='executor');n=8
        # Un segundo intento con la misma clave se bloquea antes de consumir otro lote.
        stmt=statement('execute_operational',n,'expireConsents',exp).removeprefix('SELECT ').removesuffix(';')
        held=g.scoped_stmt('executor','DO $$ BEGIN PERFORM '+stmt+'; END $$;').rsplit('COMMIT;',1)[0]
        app='gf-operational-duplicate';worker=g.scoped_stmt('executor',statement('execute_operational',n,'expireConsents',exp),app=app)
        result=i.hold_then_race(g.WRITER,held,g.WRITER,worker,app);require(result.returncode!=0 and re.search(r'ERROR:\s+P0001:\s+operational_identity_used',result.stderr),'duplicado '+result.stderr[:400])
        a=recover('executor',8,'expireConsents',exp);require(a==confirmed(dict(status='ExpiredBatch',expired=256,pending=1,externalTransfer=False)),'primer lote exacto')
        require(sql("SELECT count(*) FROM gf_fin.consent WHERE project_id='"+g.PROJECT+"' AND workspace_id='W' AND evidence_id LIKE 'OP-B-%' AND retired_reason='Expired';")=='256','duplicado retiró más')
        require(apply_check('executor',9,'expireConsents',exp)==dict(status='ExpiredBatch',expired=1,pending=0,externalTransfer=False),'segundo lote')
        require(recover('executor',8,'expireConsents',exp)==a,'resultado histórico recalculado')
        actual=json.loads(sql("SELECT result->'expiredEvidenceIds' FROM gf_fin.operational_receipt WHERE operation_id="+b.literal(key(8))+";"));require(actual==['OP-B-'+str(x).zfill(3) for x in range(1,257)],'identidades de lote privado')
        actual=json.loads(sql("SELECT result->'expiredEvidenceIds' FROM gf_fin.operational_receipt WHERE operation_id="+b.literal(key(9))+";"));require(actual==['OP-B-257'],'remanente privado')
        exp2={**exp,'workspaceId':'W2'};n0=record_count();held_rollback(10,exp2);require(record_count()==n0 and recover('executor',10,'expireConsents',exp2,'W2')==ABSENT,'rollback dejó registro')
        require(run('executor',10,'expireConsents',exp2,'W2')['expired']==0,'ejecución explícita después de rollback conocido')
        require(recover('executor',10,'expireConsents',exp)==ABSENT,'mismo UUID en otro ámbito')
        print('PASS 12B.2 operativo SQL 3 lote real 256+1, duplicado concurrente, detalle privado y rollback',flush=True)
        passwords={k:secrets.token_hex(32) for k in ('reader','writer','admin')}
        for k,role in [('reader',g.READER),('writer',g.WRITER),('admin',i.ADMIN)]:sql('ALTER ROLE '+role+' PASSWORD '+b.literal(passwords[k])+';')
        port=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(port.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',port.stdout.strip()) is not None,'puerto no loopback')
        data=json.dumps(dict(port=int(port.stdout.strip().split(':')[-1]),database=cap.DB,passwords=passwords,reader=g.READER,writer=g.WRITER,admin=i.ADMIN))
        proc=cap.run(['node','off-chain/persistence-postgres/tests/gf12b2-operational-runtime.mjs'],data,timeout=120);err=proc.stderr
        for secret in passwords.values():err=err.replace(secret,'[REDACTED]')
        print(proc.stdout,end='',flush=True);require(proc.returncode==0,'integración HTTP/pg '+err[:1500])
    print('PASS 12B.2 operativo 4/4 grupos SQL/HTTP/pg; no aceptación productiva',flush=True)
if __name__=='__main__':main()
