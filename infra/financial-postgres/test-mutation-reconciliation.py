#!/usr/bin/env python3
"""020: recuperación exacta de recibos en PostgreSQL real; no repite suites históricas."""
import copy
import importlib.util
import json
from pathlib import Path
import re
import secrets
import select
import subprocess
import sys
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('session',Path(__file__).with_name('test-financial-session.py'))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
r,i,g,f,b,cap,sql,require,ROOT=s.r,s.i,s.g,s.f,s.b,s.cap,s.sql,s.require,s.ROOT

def statement(kind,p,ids=None,w='W'):
    return 'SELECT gf_fin.reconcile_mutation('+','.join([b.literal(w),b.literal(kind),b.jsonarg(p),'NULL::jsonb' if ids is None else b.jsonarg(ids)])+');'

def recover(subject,kind,p,ids=None,w='W',context=None,error=None,role=g.WRITER):
    return g.scoped(subject,statement(kind,p,ids,w),w=context or w,error=error,role=role)

def confirmed(result):return {'status':'Confirmed','receipt':result}
ABSENT={'status':'NotObserved'}
CONFLICT={'status':'Conflict'}

def in_flight(p,eid,commit):
    # Leer mientras el otro backend todavía no confirmó. Una ausencia no acredita rollback.
    held=subprocess.Popen(i.psql_cmd(g.WRITER),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
    try:
        begin=g.scoped_stmt('executor','DO $$ BEGIN PERFORM gf_fin.apply_transition('+b.jsonarg(p)+','+b.jsonarg([eid])+'); END $$;').rsplit('COMMIT;',1)[0]
        held.stdin.write(begin+"\nSELECT 'LOCKED';\n");held.stdin.flush()
        require(bool(select.select([held.stdout],[],[],10)[0]) and held.stdout.readline().strip()=='LOCKED','mutación no llegó al punto previo al commit')
        require(recover('executor','applyTransition',p,[eid])==ABSENT,'recibo no confirmado visible')
        held.stdin.write('COMMIT;\n' if commit else 'ROLLBACK;\n');held.stdin.flush();held.stdin.close();held.wait(timeout=10)
        require(held.returncode==0,'final de transacción '+held.stderr.read()[:500])
    finally:
        if not held.stdin.closed:held.stdin.close()
        if held.poll() is None:
            try:held.wait(timeout=5)
            except subprocess.TimeoutExpired:held.kill();held.wait()
        held.stdout.close();held.stderr.close()

def main():
    with f.isolated(runtime=True):
        for n in range(5,20):sql(next((ROOT/'infra/financial-postgres').glob(f'{n:03d}_*.sql')).read_text())
        r.setup_server();before=g.snapshot()
        sql((ROOT/'infra/financial-postgres/020_mutation_reconciliation.sql').read_text())
        require(g.snapshot()==before,'migración cambió contabilidad')
        r.acl(g.READER,r.READER|{'read_session_epoch'});r.acl(g.WRITER,r.WRITER|{'read_session_epoch','lock_session_epoch','reconcile_mutation'});r.acl(i.ADMIN,r.ADMIN)
        sql("SELECT gf_fin.reconcile_mutation('W','applyIncome','{}'::jsonb,NULL);",g.WRITER,'42501')
        sql("SELECT gf_fin.reconcile_mutation('W','applyIncome','{}'::jsonb,NULL);",'fin_w','42501')
        print('PASS 12B.2 SQL 1 migración aditiva, ACL exactas y contabilidad preservada',flush=True)
        p=g.valuation(2,0);g.register(p,'recon-1');require(recover('executor','applyTransition',p,['recon-1'])==ABSENT,'ausencia inicial')
        in_flight(p,'recon-1',True);result=g.receipt('executor',p['requestId']);require(result is not None and result['successor']=='1','commit real')
        require(recover('executor','applyTransition',p,['recon-1'])==confirmed(result),'recibo exacto')
        require(recover('executor','applyTransition',{**p,'expectedHead':'1'},['recon-1'])==CONFLICT,'comando distinto')
        require(recover('executor','applyTransition',p,['other'])==CONFLICT,'consentimientos distintos')
        p2=g.valuation(3,1);g.register(p2,'recon-rollback');stable=g.snapshot();in_flight(p2,'recon-rollback',False)
        require(recover('executor','applyTransition',p2,['recon-rollback'])==ABSENT and g.snapshot()==stable,'rollback real')
        recover('outsider','applyTransition',p,['recon-1'],error='42501')
        recover('executor','applyTransition',p,['recon-1'],w='W2',error='42501')
        recover('executor','applyTransition',p,['recon-1'],role=g.READER,error='42501')
        i.issue('outsider','OwnReceipt','workspace');require(recover('outsider','applyTransition',p,['recon-1'])==ABSENT,'recibo de otro principal')
        i.admin('revoke_grant',g.principal('executor'),'W','OwnReceipt','workspace');recover('executor','applyTransition',p,['recon-1'],error='42501')
        i.issue('executor','OwnReceipt','workspace');i.admin('revoke_grant',g.principal('executor'),'W','Execute','executor')
        require(recover('executor','applyTransition',p,['recon-1'])==confirmed(result),'consulta no requiere permiso de escritura');i.issue('executor','Execute','executor')
        require(g.snapshot()==stable,'recuperación mutó estado')
        print('PASS 12B.2 SQL 2 confirmación exacta, en vuelo/rollback, conflicto, ámbito y permiso vigente',flush=True)
        # Ingreso y orden hija reales. Usar el vector de dos necesidades de 010.
        project='REC-PART';v=cap.run(['node','--input-type=module','-e',"import {postgresPartitionVector} from './off-chain/conformance/partition-vector.mjs';console.log(JSON.stringify(postgresPartitionVector(),(_,v)=>typeof v==='bigint'?String(v):v));"])
        require(v.returncode==0,'vector partición');v=g.shift(json.loads(v.stdout),g.now()-1000)
        for obj in (v['opening'],v['config']):obj['projectId']=project
        for sub in ('funder','approver'):i.principal(sub);i.member(sub)
        for sub,perm,actor in [('cfg','Accredit','source'),('funder','Write','uni'),('funder','Consent','uni'),('funder','OwnReceipt','workspace'),('approver','Consent','auth')]:i.issue(sub,perm,actor)
        r.scoped_call('cfg','open_capital_project_v2',v['opening']);r.scoped_call('cfg','configure_terms',v['config'])
        for h,c in enumerate(('C','D')):
            at=g.now();eid='REC-I-'+c;proof=cap.proof(eid,10,p=project,i=c,ref=eid,at=at);proof['assetId']=v['opening']['assetId'];r.scoped_call('cfg','accredit_income',proof)
            at=g.now();income=cap.command(eid,head=h,amount=10,p=project,i=c,at=at);income.update(validFrom=str(at),validUntil=str(at+300000))
            actual=r.scoped_call('funder','apply_income',income);require(recover('funder','applyIncome',income)==confirmed(actual),'ingreso exacto');require(recover('funder','applyIncome',{**income,'amount':'9'})==CONFLICT,'conflicto ingreso')
        at=g.now();cfg=v['config'];a=v['opening'];needs={x['needId']:x for x in cfg['needs']};lines=[]
        for idx,(c,n) in enumerate((('C','N'),('D','E'))):
            z=needs[n];lines.append(dict(partition=str(idx),line=dict(commitmentId=c,needId=n,recipientId=z['recipientId'],amount='5',recognizedQuanta='30',commitmentVersion='1',agreementVersion='1',agreementEvidenceId=a['agreementEvidenceId'],valuationVersion=z['valuation']['version'],valuationEvidenceId=z['valuation']['evidenceId'],authorizationVersion=z['authorization']['version'],authorizationEvidenceId=z['authorization']['evidenceId'])))
        m=dict(profile='dual-adaptive/v2',scopeId='W',projectId=project,unitId=a['unitId'],assetId=a['assetId'],at=str(at),validUntil=str(at+60000),rateVersion=cfg['rate']['version'],rateEvidenceId=cfg['rate']['evidenceId'],atomicity='Partitionable',lines=lines)
        sel=dict(manifest=m,index='0',expectedHead='2',executorId='executor');ids=['REC-P-AUTH','REC-P-UNI']
        for sub,actor,e in [('approver','auth',ids[0]),('funder','uni',ids[1])]:r.scoped_call(sub,'register_partition_consent',dict(actorId=actor,evidenceId=e,validFrom=str(at),validUntil=str(at+60000),selection=sel))
        actual=g.scoped('executor','SELECT gf_fin.apply_partition('+b.jsonarg(sel)+','+b.jsonarg(ids)+');');require(actual['successor']=='3','hijo aplicado')
        counts=cap.counts(p=project);capital=g.scoped('reader','SELECT gf_fin.read_capital(\'W\','+b.literal(project)+');',role=g.READER)
        require(recover('executor','applyPartition',sel,ids)==confirmed(actual),'recibo hijo con metadatos')
        require(recover('executor','applyPartition',{**sel,'expectedHead':'3'},ids)==CONFLICT,'hijo comando cambiado')
        require(recover('executor','applyPartition',{**sel,'index':'1'},ids)==ABSENT,'otro hijo')
        require(recover('executor','applyPartition',sel,list(reversed(ids)))==CONFLICT,'orden de evidencias')
        require(cap.counts(p=project)==counts and g.scoped('reader','SELECT gf_fin.read_capital(\'W\','+b.literal(project)+');',role=g.READER)==capital,'consulta cambió efectos')
        print('PASS 12B.2 SQL 3 ingreso y partición reales, coincidencia completa y sin efectos adicionales',flush=True)
        passwords={k:secrets.token_hex(32) for k in ('reader','writer','admin')}
        for k,role in [('reader',g.READER),('writer',g.WRITER),('admin',i.ADMIN)]:sql('ALTER ROLE '+role+' PASSWORD '+b.literal(passwords[k])+';')
        port=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(port.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',port.stdout.strip()) is not None,'puerto no loopback')
        data=json.dumps(dict(port=int(port.stdout.strip().split(':')[-1]),database=cap.DB,passwords=passwords,reader=g.READER,writer=g.WRITER,admin=i.ADMIN))
        proc=cap.run(['node','off-chain/persistence-postgres/tests/gf12b2-reconciliation-runtime.mjs'],data,timeout=120);err=proc.stderr
        for secret in passwords.values():err=err.replace(secret,'[REDACTED]')
        print(proc.stdout,end='',flush=True);require(proc.returncode==0,'integración HTTP/pg '+err[:1500])
    print('PASS 12B.2 reconciliación 4/4 grupos SQL/HTTP/pg; no aceptación productiva',flush=True)
if __name__=='__main__':main()
