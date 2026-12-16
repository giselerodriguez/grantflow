#!/usr/bin/env python3
"""CORE-12A: prueba real dirigida de 010 sobre PostgreSQL desechable."""
import concurrent.futures, copy, hashlib, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('mandates',Path(__file__).with_name('test-agreement-mandates.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
f=m.f;b=m.b;cap=m.cap;sql=m.sql;call=m.call;require=m.require
HEADER=['profile','scopeId','projectId','unitId','assetId','at','validUntil','rateVersion','rateEvidenceId']
LINE=['commitmentId','needId','recipientId','amount','recognizedQuanta','commitmentVersion','agreementVersion','agreementEvidenceId','valuationVersion','valuationEvidenceId','authorizationVersion','authorizationEvidenceId']

def vector(n=2,limit=100):
    r=cap.run(['node','--input-type=module','-e',f"import {{postgresPartitionVector}} from './off-chain/conformance/partition-vector.mjs';console.log(JSON.stringify(postgresPartitionVector({n},{limit}n),(_,v)=>typeof v==='bigint'?String(v):v));"])
    require(r.returncode==0,'corpus '+r.stderr[:1000]);return json.loads(r.stdout)

def setup(p,v,n=2):
    opening=copy.deepcopy(v['opening']);config=copy.deepcopy(v['config']);opening['projectId']=config['projectId']=p
    call('open_capital_project_v2',opening,'fin_c');call('configure_terms',config,'fin_c')
    cs=['C','D'] if n==2 else ['C'+str(i).zfill(2) for i in range(n)];amount=10 if n==2 else 1
    for h,c in enumerate(cs):
        e='I-'+c;proof=cap.proof(e,amount,p=p,i=c,ref=p+'-'+e);proof['assetId']=opening['assetId'];cap.accredit(proof);cap.apply(cap.command(e,head=h,version=0,amount=amount,p=p,i=c))

def manifest(p,n=2):
    z=b.obs(p);t=z['terms'];c=z['capital'];a=t['agreements'][0];ns={x['needId']:x for x in t['needs']};cs={x['commitmentId']:x for x in c['commitments']}
    pairs=[('C','N'),('D','E')] if n==2 else [('C'+str(i).zfill(2),'N'+str(i).zfill(2)) for i in range(n)]
    ls=[];amount=5 if n==2 else 1
    for i,(cid,nid) in enumerate(pairs):
        x=ns[nid];l=dict(commitmentId=cid,needId=nid,recipientId=x['recipientId'],amount=str(amount),recognizedQuanta=str(amount*6),commitmentVersion=cs[cid]['version'],agreementVersion=a['version'],agreementEvidenceId=a['evidenceId'],valuationVersion=x['valuation']['version'],valuationEvidenceId=x['valuation']['evidenceId'],authorizationVersion=x['authorization']['version'],authorizationEvidenceId=x['authorization']['evidenceId'])
        ls.append(dict(partition=str(i if n==2 else i//16),line=l))
    return dict(profile='dual-adaptive/v2',scopeId='W',projectId=p,unitId=c['unitId'],assetId=c['assetId'],at='10',validUntil='11',rateVersion=t['rate']['version'],rateEvidenceId=t['rate']['evidenceId'],atomicity='Partitionable',lines=ls)

def pid(m):
    # Material independiente del JS y del SQL; fixture textual para verificar el digest cruzado.
    data='|'.join(['grantflow/partition-plan/v2']+[m[k] for k in HEADER]+[m['atomicity']])+'\n'+'\n'.join('|'.join([x['partition']]+[x['line'][k] for k in LINE]) for x in m['lines'])
    return 'part-v2:'+hashlib.sha256(data.encode('ascii')).hexdigest()

def selection(m,i,h):return dict(manifest=m,index=str(i),expectedHead=str(h),executorId='executor')
def atomic(q):
    m=q['manifest'];i=q['index'];oid=pid(m)+':'+i
    return dict(workspaceId=m['scopeId'],projectId=m['projectId'],requestId=oid,executorId=q['executorId'],expectedHead=q['expectedHead'],operation='Settle',at=m['at'],validUntil=m['validUntil'],atomicity='Atomic',orderId=oid,rateVersion=m['rateVersion'],rateEvidenceId=m['rateEvidenceId'],lines=[x['line'] for x in m['lines'] if x['partition']==i])
def register(q,actor,e,error=None):
    x=dict(actorId=actor,evidenceId=e,validFrom='0',validUntil='20',selection=q);return call('register_partition_consent',x,b.ACTORS[actor],error)
def evidence(q,prefix):
    ids=[prefix+'-auth',prefix+'-uni']
    for actor,e in zip(['auth','uni'],ids):
        r=register(q,actor,e);require(r['status']=='Consented' and r['planId']==pid(q['manifest']) and r['orderId']==atomic(q)['orderId'],'identidad de consentimiento')
    return ids

def stmt(q,ids):return f'SELECT gf_fin.apply_partition({b.jsonarg(q)},{b.jsonarg(ids)});'
def apply(q,ids,role='fin_w',error=None):
    s=sql(stmt(q,ids),role,error);return None if error else json.loads(s)
def progress(m,role='fin_r',error=None):
    s=sql(f"SELECT gf_fin.read_partition_progress('W',{b.literal(m['projectId'])},{b.literal(pid(m))});",role,error);return None if error or not s else json.loads(s)
def check(p,expected):
    z=b.obs(p);c=z['capital'];a=z['terms']['agreements'][0];values=[c[k] for k in ('capital','disbursed','returned','remaining')]+[a['spent']];require(values==list(map(str,expected)),'checkpoint '+str(values));require(int(c['capital'])==sum(int(c[k]) for k in ('disbursed','returned','remaining')),'conservación')
def reject(q,ids,error='P0001',role='fin_w'):
    p=q['manifest']['projectId'];before=b.obs(p);counts=b.durable_counts(p);apply(q,ids,role,error);require(b.obs(p)==before and b.durable_counts(p)==counts,'rechazo cambió estado')
def js_id(m):
    js="import {readFileSync} from 'node:fs';import {inspectPartitionPlan} from './off-chain/economic-contracts/partition-plan.mjs';console.log(inspectPartitionPlan(JSON.parse(readFileSync(0,'utf8'))).planId);"
    r=cap.run(['node','--input-type=module','-e',js],json.dumps(m));require(r.returncode==0,'codec JS '+r.stderr[:1000]);return r.stdout.strip()
def main():
    v=vector()
    with f.isolated():
        for migration in ('005_eligibility.sql','006_settlement_consent.sql','007_eligibility_status.sql','008_agreement_mandates.sql','009_consent_lifecycle.sql'):sql((ROOT/'infra/financial-postgres'/migration).read_text())
        # Compatibilidad de evidencias 009, instalando 010 sobre datos existentes.
        p='MIGRATE';setup(p,v);old=atomic(selection(manifest(p),0,2));old['requestId']=old['orderId']='ordinary';old_ids=[b.consent(old,a) for a in ('auth','uni')];before=b.obs(p)
        sql((ROOT/'infra/financial-postgres/010_partitionable.sql').read_text());require(b.obs(p)==before,'migración alteró observación');b.apply(old,old_ids);check(p,[20,5,0,15,30]);
        for role,query in [('fin_r','SELECT * FROM gf_fin.partition_plan;'),('fin_w','DELETE FROM gf_fin.partition_plan;'),('fin_w',"SELECT gf_fin.apply_transition_internal_008('{}','[]');"),('c_auth',"SELECT gf_fin.register_consent_internal_009('{}');"),('fin_w',"SELECT gf_fin.apply_income_internal_004('{}');"),('fin_w',"SELECT gf_fin.partition_descriptor('{}');")]:sql(query,role,'42501')
        print('PASS 12A SQL 1 migración, recibos anteriores y encapsulamiento de rutas internas',flush=True)
        p='PART';setup(p,v);mp=manifest(p);q0,q1=selection(mp,0,2),selection(mp,1,2);require(pid(mp)==js_id(mp),'digest JS/Python');d=json.loads(sql(f'SELECT gf_fin.partition_descriptor({b.jsonarg(mp)});'));require(d==dict(planId=pid(mp),childCount=2),'digest SQL independiente');require(progress(mp) is None,'propuesta no registrada')
        for i,mut in enumerate(('duplicate','gap','same_need','same_capital','numeric','order','atomicity')):
            bad=copy.deepcopy(mp)
            if mut=='duplicate':bad['lines'][1]['line']=bad['lines'][0]['line']
            elif mut=='gap':bad['lines'][1]['partition']='2'
            elif mut=='same_need':bad['lines'][1]['line']['needId']='N'
            elif mut=='same_capital':bad['lines'][1]['line']['commitmentId']='C'
            elif mut=='numeric':bad['lines'][0]['line']['amount']='05'
            elif mut=='order':bad['lines'].reverse()
            else:bad['atomicity']='Atomic'
            register(selection(bad,0,2),'auth','bad-'+str(i),'P0001')
        b.consent(atomic(q0),'auth',error='P0001');b.rejected(atomic(q0),reason='partition_manifest_required');cap.apply(cap.command('new',head=2,version=1,amount=1,p=p,request=pid(mp)+':0'),error='P0001')
        ids0=evidence(q0,'part0');ids1=evidence(q1,'part1');require(progress(mp)['applied']==[],'registro produjo efecto');progress(mp,'outsider','42501');reject(q0,ids1);reject(q0,ids0[:1]);reject(q0,ids0,role='outsider',error='42501');altered=copy.deepcopy(mp);altered['lines'][1]['line'].update(amount='4',recognizedQuanta='24');reject(selection(altered,0,2),ids0)
        r=apply(q1,ids1);require(r['status']=='Accounted' and r['externalTransfer'] is False and r['partitionIndex']=='1','hijo confirmado');require(apply(q1,ids1)==r,'retry idéntico');check(p,[20,5,0,15,30]);reject(q0,ids0);q0['expectedHead']='3';apply(q0,ids0);check(p,[20,10,0,10,60]);require([x['index'] for x in progress(mp)['applied']]==['0','1'],'conciliación');require(progress(mp)['manifest']==mp,'manifiesto original');reject(dict(q1,expectedHead='4'),ids1)
        print('PASS 12A SQL 2 identidad común, ataques, hijos independientes, replay y conciliación',flush=True)
        p='FULL';setup(p,v);mp=manifest(p);mp['lines'][1]['line'].update(amount='4',recognizedQuanta='24');q=selection(mp,1,2);ids=evidence(q,'full');reject(q,ids);check(p,[20,0,0,20,0]);require(progress(mp)['applied']==[],'FULL_REQUIRED no aplicado')
        p='LIMIT';setup(p,vector(2,40));mp=manifest(p);q0,q1=selection(mp,0,2),selection(mp,1,2);ids0=evidence(q0,'lim0');ids1=evidence(q1,'lim1');apply(q0,ids0);reject(dict(q1,expectedHead='3'),ids1);check(p,[20,5,0,15,30]);require(len(progress(mp)['applied'])==1,'sin reversión global');b.apply(b.command(p,'RetireCommitment',3,30,commitmentId='D'));check(p,[20,5,10,5,30]);reject(dict(q1,expectedHead='4'),ids1)
        print('PASS 12A SQL 3 FULL_REQUIRED, máximo compartido y recuperación tras ejecución parcial',flush=True)
        p='RACE';setup(p,v);mp=manifest(p);qs=[selection(mp,i,2) for i in range(2)];ids=[evidence(q,'race'+str(i)) for i,q in enumerate(qs)]
        def attempt(i):return cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','fin_w','-d',cap.DB],stmt(qs[i],ids[i]))
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:rs=list(pool.map(attempt,range(2)))
        require(sum(r.returncode==0 for r in rs)==1,'un ganador por cabeza');loser=next(i for i,r in enumerate(rs) if r.returncode!=0);require('head_time_phase' in rs[loser].stderr,'conflicto de cabeza esperado');check(p,[20,5,0,15,30]);apply(dict(qs[loser],expectedHead='3'),ids[loser]);check(p,[20,10,0,10,60])
        print('PASS 12A SQL 4 carrera entre hijos, conciliación y rebase sin nuevo consentimiento',flush=True)
        p='SEVENTEEN';setup(p,vector(17,200),17);mp=manifest(p,17);require(pid(mp)==js_id(mp),'digest 17 líneas');q0,q1=selection(mp,0,17),selection(mp,1,17);ids0=evidence(q0,'large0');ids1=evidence(q1,'large1');atomic17=atomic(q0);atomic17.update(requestId='ordinary-17',orderId='ordinary-17',lines=[x['line'] for x in mp['lines']]);b.rejected(atomic17);r0=apply(q0,ids0);r1=apply(dict(q1,expectedHead='18'),ids1);require([len(r['effects']['lines']) for r in (r0,r1)]==[16,1],'16+1');check(p,[17,17,0,0,102]);require(len(progress(mp)['applied'])==2,'17 líneas conciliadas')
        print('PASS 12A SQL 5 liquidación institucional 17 líneas 16+1 y checkpoint independiente',flush=True)
        p='LEGACY';b.setup(p);b.funds(p,'I1',amount=10);x=b.order(p,1,amount=5,version=1,at=10,order_id='part-v2:legacy');b.execute(x,['auth','uni']);require(b.obs(p)['capital']['disbursed']=='5','v1 preservado');wrong=copy.deepcopy(mp);wrong['projectId']=p;wrong['assetId']='lovelace';register(selection(wrong,0,2),'auth','legacy-fail','P0001')
        print('PASS 12A SQL 6 perfil histórico conserva Atomic y rechaza manifiesto sucesor',flush=True)
    print('PASS 12A SQL 6/6 grupos Partitionable; no aceptación de producción',flush=True)
if __name__=='__main__':main()
