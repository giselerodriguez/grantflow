#!/usr/bin/env python3
"""10B: servidor real aislado. No reproduce el modelo Reference como oráculo."""
import concurrent.futures
import copy
import importlib.util
import json
import re
from pathlib import Path
import time
import sys
import uuid

ROOT=Path(__file__).resolve().parents[2]
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('capital_test',Path(__file__).with_name('test-capital.py'))
cap=importlib.util.module_from_spec(spec);spec.loader.exec_module(cap)
cap.NAME='grantflow-fin10b-'+uuid.uuid4().hex
require=cap.require;sql=cap.sql;call=cap.call;literal=cap.literal
r=cap.run(['node','--input-type=module','-e',"import {postgresVector} from './off-chain/conformance/postgres-vector.mjs';console.log(JSON.stringify(postgresVector(),(_,v)=>typeof v==='bigint'?String(v):v));"])
require(r.returncode==0,'corpus 09C: '+r.stderr)
V=json.loads(r.stdout); W='W'; P='P-DUAL'; ACTORS={'auth':'c_auth','uni':'c_uni','quote-authority':'c_quote','val':'c_val','rep-uni':'c_rep_uni','rep-partner':'c_rep_partner','partner':'c_partner','rep-new':'c_new','promoter':'c_promoter'}

def jsonarg(v):return literal(json.dumps(v,separators=(',',':')))+'::jsonb'
def obs(project=P,role='fin_r',error=None):
    w,j=literal(W),literal(project)
    s=sql(f"SELECT jsonb_build_object('capital',gf_fin.read_capital({w},{j}),'terms',gf_fin.read_terms({w},{j}));",role,error)
    return None if error else json.loads(s)
def trace(project,h):return json.loads(sql(f'SELECT gf_fin.read_transition({literal(W)},{literal(project)},{h});','fin_r'))
def durable_counts(project):
    cond=f"workspace_id='W' AND project_id={literal(project)}"
    return sql(f"SELECT (SELECT count(*) FROM gf_fin.transition WHERE {cond})||'|'||(SELECT count(*) FROM gf_fin.receipt WHERE {cond})||'|'||(SELECT count(*) FROM gf_fin.consent WHERE {cond} AND used_at IS NOT NULL);")
def attest(project,e,amount=10,at=0,i='C'):
    return cap.accredit(cap.proof(e,amount,p=project,i=i,at=at,ref=project+'-'+e))
def funds(project,e,head=0,version=0,amount=10,at=0,i='C'):
    attest(project,e,amount,at,i)
    return cap.apply(cap.command(e,head=head,version=version,amount=amount,p=project,i=i,at=at))
def command(project,op,h,at,**extra):return dict(workspaceId=W,projectId=project,requestId=f'{op}-{h}',executorId='executor',operation=op,expectedHead=str(h),at=str(at),**extra)
def consent(p,actor,suffix='',end='100',role=None,error=None):
    eid=f"cons-{p['requestId']}-{actor}{suffix}"
    c=dict(actorId=actor,evidenceId=eid,validFrom='0',validUntil=end,command=p)
    z=call('register_consent',c,role or ACTORS[actor],error)
    if error:return None
    require(z['status']=='Consented' and z['externalTransfer'] is False,'consent status');return eid

def apply(p,ids=None,role='fin_w',error=None):
    s=sql(f'SELECT gf_fin.apply_transition({jsonarg(p)},{jsonarg(ids or [])});',role,error)
    if error:return None
    x=json.loads(s);require(x['status']=='Accounted' and x['institutionalAccounting'] is True and x['externalTransfer'] is False,'alcance efecto');return x

def execute(p,actors):return apply(p,[consent(p,a) for a in actors])
def rejected(p,ids=None,error='P0001',role='fin_w',reason=None):
    j=p['projectId'];before=obs(j);counts=durable_counts(j)
    if reason:
        r=cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-U',role,'-d',cap.DB],f'SELECT gf_fin.apply_transition({jsonarg(p)},{jsonarg(ids or [])});')
        require(r.returncode!=0 and re.search(r'ERROR:\s+'+re.escape(error)+r':\s+'+re.escape(reason)+r'(?:\s|$)',r.stderr) is not None,'motivo esperado '+reason+': '+r.stderr.strip()[:1500])
    else:apply(p,ids,role,error)
    require(obs(j)==before and durable_counts(j)==counts,'rechazo cambió efectos/acuse/consumos de consentimiento')
def setup(project=P,change=lambda x:None):
    opening=copy.deepcopy(V['opening']);config=copy.deepcopy(V['config']);opening['projectId']=config['projectId']=project;change(config)
    call('open_capital_project',opening,'fin_c');call('configure_terms',config,'fin_c');return config

def ck(n):
    x=obs();c=x['capital'];t=x['terms'];commit=c['commitments'][0] if c['commitments'] else None;ne=t['needs'][0];ag=t['agreements'][0];r=t['rate'];row=V['checkpoints'][n]
    actual=[c[k] for k in ('capital','disbursed','returned','remaining')]+[ne['paid'],ag['spent'],r['version'],ne['valuation']['amount'],ne['authorization']['limit'],ag['totalLimit'],commit['version'] if commit else '0',t['phase'],t['orderCount'],c['incomeCount']]
    require(actual==row,f'checkpoint {n}: {actual} != {row}')
    require(c['head']==t['head']==str(n) and c['recognized']==ne['paid']==t['categories'][0]['spent']==t['relations'][0]['spent'],'head/consumo compartido')
    require(ne['recipientId']=='supplier' and ne['beneficiaryId']=='uni' and ne['valuationAuthorityId']=='val' and ne['authorizationAuthorityId']=='auth','identidades need')
    if commit:require(commit['refundOwnerId']=='refund' and commit['funderId']=='uni' and commit['validUntil']=='30','identidades commitment')

def order(project,h,amount=5,version=1,at=10,factor=6,order_id='O',rate_version=1,rate_evidence='R1',lines=None):
    l=copy.deepcopy(V['transitions'][0][0]['lines'][0]);l.update(amount=str(amount),recognizedQuanta=str(amount*factor),commitmentVersion=str(version));return command(project,'Settle',h,at,validUntil=str(at+1),atomicity='Atomic',orderId=order_id,rateVersion=str(rate_version),rateEvidenceId=rate_evidence,lines=lines or [l])

def main():
    started=False
    try:
        r=cap.run(['docker','run','--rm','-d','--pull=never','--network','none','--name',cap.NAME,'--tmpfs','/var/lib/postgresql/data','-e','POSTGRES_USER=gf_admin','-e','POSTGRES_DB='+cap.DB,'-e','POSTGRES_HOST_AUTH_METHOD=trust',cap.IMAGE])
        require(r.returncode==0,'contenedor aislado: '+r.stderr[:1000]);started=True
        for _ in range(60):
            if cap.run(['docker','exec',cap.NAME,'pg_isready','-h','127.0.0.1','-U','gf_admin','-d',cap.DB],timeout=5).returncode==0:break
            time.sleep(1)
        else:raise RuntimeError('PostgreSQL no listo')
        print('PG_VERSION='+sql('SHOW server_version;'),flush=True)
        for f in ('001_capital.sql','002_transitions.sql'):sql((ROOT/'infra/financial-postgres'/f).read_text())
        sql("""CREATE ROLE fin_c LOGIN; CREATE ROLE fin_a LOGIN; CREATE ROLE fin_w LOGIN; CREATE ROLE fin_r LOGIN; CREATE ROLE outsider LOGIN;
GRANT gf_fin_config TO fin_c; GRANT gf_fin_attestor TO fin_a; GRANT gf_fin_writer TO fin_w,outsider; GRANT gf_fin_reader TO fin_r;
INSERT INTO gf_fin.scope_grant VALUES ('W','fin_c','Configure','promoter'),('W','fin_a','Accredit','source'),('W','fin_w','Write','uni'),('W','fin_w','Execute','executor'),('W','fin_r','Read','workspace');""" + '\n'.join(f"CREATE ROLE {login} LOGIN;GRANT gf_fin_consenter TO {login};INSERT INTO gf_fin.scope_grant VALUES ('W','{login}','Consent',{literal(actor)});" for actor,login in ACTORS.items()))
        call('open_capital_project',V['opening'],'fin_c');cap.accredit(cap.proof('early'),error='P0001')
        call('configure_terms',V['config'],'fin_w','42501')
        require(call('configure_terms',V['config'],'fin_c')['status']=='Configured','configure terms');ck(0)
        call('configure_terms',V['config'],'fin_c','P0001')
        sql("UPDATE gf_fin.need SET paid=100;",'fin_w','42501');sql("SELECT * FROM gf_fin.consent;",'fin_r','42501');sql("SELECT gf_fin.formula('{\"kind\":\"FIXED\",\"amount\":\"1\"}'::jsonb,1::gf_fin.u256,'FLOOR');",'fin_w','42501')
        require(json.loads(sql("SELECT gf_fin.read_genesis('W','P-DUAL');",'fin_r'))['rate']==V['config']['rate'],'genesis')
        rules={r['effect']:r['amount'] for r in obs()['terms']['rules']};require(rules=={'ContributionObligation':'100','AuthorizationMaximum':'100'},'obligación/máximo')
        print('PASS 10B SQL 1 migraciones aisladas, génesis, fronteras de permisos y fórmulas',flush=True)
        funds(P,'I1');ck(1);funds(P,'I2',1,1,at=1);ck(2)
        require(cap.counts()=='2|2|20','procedencia')
        print('PASS 10B SQL 2 prefijo común de capital, sin ingresos fabricados',flush=True)

        p,actors=V['transitions'][0];p=copy.deepcopy(p)
        rejected(p,[],reason='consents');consent(p,'auth',role='c_uni',error='42501')
        ids=[consent(p,a) for a in actors]
        rejected(p,ids[:1],reason='consents');rejected(p,[ids[0],ids[0]],reason='consent_binding');rejected(p,ids,role='outsider',error='42501')
        for l in [dict(p['lines'][0],recipientId='other'),dict(p['lines'][0],recognizedQuanta='31'),dict(p['lines'][0],commitmentVersion='1'),dict(p['lines'][0],authorizationVersion='2'),dict(p['lines'][0],amount='05')]:rejected(dict(p,lines=[l]),ids)
        rejected(dict(p,validUntil='21'),ids,reason='rate_binding');rejected(dict(p,atomicity='Partitionable'),ids,reason='settlement_window')
        rejected(dict(p,lines=p['lines']*2),ids,reason='duplicate_pair')
        # Revocación vigente de autoridad; misma evidencia no autoriza hasta restaurar la facultad explícita.
        sql("DELETE FROM gf_fin.scope_grant WHERE login_name='c_auth' AND capability='Consent';");rejected(p,ids,reason='consent_revoked')
        sql("INSERT INTO gf_fin.scope_grant VALUES ('W','c_auth','Consent','auth');")
        r1=apply(p,ids);ck(3);require(apply(p,ids)==r1 and cap.receipt(W,P,p['requestId'])==r1,'acuse/idempotencia')
        rejected(dict(p,at='11'),ids);rejected(dict(p,expectedHead='3',requestId='replay'),ids,reason='order_replay')
        require(trace(P,3)['effects']['k']=='6' and len(trace(P,3)['evidence'])==2,'histórico O1')
        print('PASS 10B SQL 3 consentimiento, revocación, versiones, conversión, orden atómico y replay',flush=True)

        for idx,(p,actors) in enumerate(V['transitions'][1:],4):
            if p['operation']=='ReviseAuthorization':
                bad=order(P,6,amount=1,version=4,at=21,factor=7,rate_version=2,rate_evidence='R2',order_id='obsolete');bad['lines'][0].update(valuationVersion='2',valuationEvidenceId='V2');rejected(bad,reason='need_binding')
            if p['operation']=='RetireCommitment':rejected(dict(p,at='29',requestId='early-retire'),reason='retire_not_eligible')
            execute(p,actors);ck(idx)
        h1=trace(P,3);h2=trace(P,5);ret=trace(P,9)
        require(h1['effects']['rate']['evidenceId']=='R1' and h2['effects']['rate']['evidenceId']=='R2' and h1['effects']['lines'][0]['recognizedQuanta']=='30' and h2['effects']['lines'][0]['recognizedQuanta']=='14','cotizaciones históricas')
        require(ret['effects']['refundOwnerId']=='refund' and ret['effects']['amount']=='13','recuperación')
        require(durable_counts(P)=='9|11|9', 'cantidad de transiciones, acuses y consentimientos')
        rejected(command(P,'FinishClosing',11,100));print('PASS 10B SQL 4 vector dual 12/12, históricos 30+14, devolución 13 y cierre',flush=True)

        config=setup('ADAPT');funds('ADAPT','I1',amount=20)
        rule=copy.deepcopy(config['rules'][1]);rule.update(version='2',evidenceId='rule-new',baseVersion='2',validFrom='10',formula={'kind':'CAPPED_PERCENTAGE','p':'1','q':'2','cap':'40'})
        base=dict(config['bases'][0],version='2',amount='80')
        rev=command('ADAPT','ReviseRule',1,10,targetId=rule['ruleId'],after={'rule':rule,'base':base})
        delegated=[consent(rev,a,'-bad') for a in ('rep-uni','rep-partner')];rejected(rev,delegated)
        execute(rev,['uni','partner']);require(next(r for r in obs('ADAPT')['terms']['rules'] if r['ruleId']==rule['ruleId'])['amount']=='40','nuevo máximo de fórmula')
        pol=copy.deepcopy(config['revisionPolicies'][0]);pol.update(version='2',validFrom='11');pol['grants'][0].update(actorId='rep-new',grantId='g-new');
        for grant in pol['grants']:grant['validFrom']='11'
        dele=command('ADAPT','ReviseDelegation',2,11,targetId='A',after=pol)
        rejected(dele,[consent(dele,a,'-bad') for a in ('rep-uni','rep-partner')]);execute(dele,['uni','partner'])
        ag=copy.deepcopy(V['transitions'][5][0]['after']);a=command('ADAPT','ReviseAgreement',3,12,targetId='A',after=ag)
        rejected(a,[consent(a,k,'-bad') for k in ('rep-uni','rep-partner')]);execute(a,['rep-new','rep-partner']);require(obs('ADAPT')['terms']['agreements'][0]['totalLimit']=='40','nueva delegación')
        require(trace('ADAPT',2)['effects']['before']['base']['amount']=='250' and trace('ADAPT',2)['effects']['after']['base']['amount']=='80','base histórica')
        print('PASS 10B SQL 5 revisión de fórmula/base y delegación mediante titulares directos',flush=True)

        def cap50(c):c['rules'][1]['formula']['cap']='50'
        for kind in ('Agreement','Category','Need'):
            def change(c):
                cap50(c);c['rules'][1]['scopeKind']=kind;c['rules'][1]['scopeId']={'Agreement':'A','Category':'health','Need':'N'}[kind]
            project='AGG-'+kind;setup(project,change);funds(project,'I1',amount=4);funds(project,'I2',head=1,amount=10,at=1,i='D')
            o=order(project,2,4,version=1);l=dict(o['lines'][0],commitmentId='D',amount='5',recognizedQuanta='30');o['lines'].append(l)
            rejected(o,[consent(o,a) for a in ('auth','uni')],reason={'Agreement':'agreement_aggregate','Category':'category_aggregate','Need':'relation_aggregate'}[kind]);require(obs(project)['capital']['remaining']=='14','rechazo agregado')
            ok=order(project,2,4,version=1,order_id='OK');ok['requestId']='ok-2';execute(ok,['auth','uni']);require(obs(project)['terms']['agreements'][0]['spent']=='24','consumo agregado')
        print('PASS 10B SQL 6 límites de fórmula por acuerdo/categoría/relación sin duplicación entre compromisos',flush=True)

        for coverage,demand,limit,accepted in [('PARTIAL_ALLOWED','100','100',True),('FULL_REQUIRED','100','100',False),('FULL_REQUIRED','98','98',True),('FULL_REQUIRED','98','97',False)]:
            project='FULL-'+coverage+'-'+demand+'-'+limit
            def change(c):
                c['rate'].update(p='7',q='10',validUntil='100');c['needs'][0]['coverage']=coverage;c['needs'][0]['valuation']['amount']=demand;c['needs'][0]['authorization']['limit']=limit
            setup(project,change);funds(project,'I1',amount=20);p=order(project,1,14,factor=7);ids=[consent(p,a) for a in ('auth','uni')]
            if accepted:apply(p,ids);require(obs(project)['terms']['needs'][0]['paid']=='98','reconocimiento exacto')
            else:rejected(p,ids,reason='need_aggregate_or_full')
        print('PASS 10B SQL 7 representabilidad 100/7, FULL_REQUIRED y autorización residual',flush=True)

        setup('RACE');funds('RACE','I1',amount=20);p=order('RACE',1);ids=[consent(p,a) for a in ('auth','uni')]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:apply(p,ids),range(2)))
        require(results[0]==results[1]==cap.receipt(W,'RACE',p['requestId']) and obs('RACE')['capital']['disbursed']=='5','duplicación concurrente')
        early=command('RACE','BeginClosing',2,11);rejected(early);execute(early,['promoter'])
        rejected(command('RACE','FinishClosing',3,11));execute(command('RACE','RetireCommitment',3,11,commitmentId='C'),[]);execute(command('RACE','FinishClosing',4,11),[])
        require(obs('RACE')['capital']['returned']=='15' and obs('RACE')['terms']['phase']=='Closed','cierre anticipado')
        print('PASS 10B SQL 8 acuse concurrente único, cierre consentido y devolución sin veto',flush=True)
        print('PASS 10B SQL 8/8 grupos; vector dual 12/12',flush=True)
    finally:
        if started:
            r=cap.run(['docker','rm','-f',cap.NAME]);require(r.returncode==0,'no se eliminó contenedor de ensayo');print('PASS 10B contenedor aislado eliminado',flush=True)

if __name__=='__main__':main()
