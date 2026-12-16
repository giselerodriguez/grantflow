#!/usr/bin/env python3
"""CORE-12A: consentimiento y cabeza de liquidación; sólo PostgreSQL desechable."""
import copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('runtime',Path(__file__).with_name('test-final.py'))
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
b=f.b;cap=f.cap;sql=f.sql;call=f.call;require=f.require

def setup(project,v):
    opening=copy.deepcopy(v['opening']);config=copy.deepcopy(v['config']);opening['projectId']=config['projectId']=project
    call('open_capital_project_v2',opening,'fin_c');call('configure_terms',config,'fin_c')
    proof=cap.proof('I1',20,p=project,ref=project+'-I1');proof['assetId']=opening['assetId'];cap.accredit(proof)
    cap.apply(cap.command('I1',head=0,version=0,amount=20,p=project))
    return config

def order(p):return b.order(p,1,amount=5,version=1,at=10,order_id='O')
def ids(x,suffix=''):return [b.consent(x,a,suffix) for a in ('auth','uni')]
def valuation(p,config,need):
    v=copy.deepcopy(next(n['valuation'] for n in config['needs'] if n['needId']==need));v.update(version='2',evidenceId='changed-'+need,amount=str(int(v['amount'])-1),validFrom='9')
    b.execute(b.command(p,'ReviseValuation',1,9,targetId=need,after=v),['val'])
def checkpoint(p):
    z=b.obs(p);c=z['capital'];n={x['needId']:x for x in z['terms']['needs']};a=z['terms']['agreements'][0]
    require([c[k] for k in ('capital','disbursed','returned','remaining','recognized')]==['20','5','0','15','30'],'conservación')
    require(n['N']['paid']=='30' and n['E']['paid']=='0' and a['spent']=='30','acumulados')

def main():
    out=cap.run(['node','--input-type=module','-e',"import {postgresEligibilityVector} from './off-chain/conformance/eligibility-vector.mjs';console.log(JSON.stringify(postgresEligibilityVector(),(_,v)=>typeof v==='bigint'?String(v):v));"])
    require(out.returncode==0,'corpus '+out.stderr[:1000]);v=json.loads(out.stdout)
    with f.isolated():
        sql((ROOT/'infra/financial-postgres/005_eligibility.sql').read_text())
        # Consentimiento preexistente antes de instalar 006: no se le atribuye un sello retroactivo.
        config=setup('PREVIOUS',v);previous=order('PREVIOUS');previous_ids=ids(previous)
        sql((ROOT/'infra/financial-postgres/006_settlement_consent.sql').read_text())
        valuation('PREVIOUS',config,'E');b.rejected(dict(previous,expectedHead='2'),previous_ids,reason='consent_binding')
        require(sql("SELECT count(*) FROM gf_fin.consent WHERE project_id='PREVIOUS' AND settlement_binding IS NOT NULL;")=='0','no reescritura histórica')
        print('PASS 12A SQL 1 evidencia anterior sin promoción retroactiva',flush=True)
        p='INDEPENDENT';config=setup(p,v);x=order(p);e=ids(x)
        long=dict(x,validUntil='12',requestId='expired-window');short=[b.consent(long,a,end='11') for a in ('auth','uni')];b.rejected(long,short,reason='consent_binding')
        valuation(p,config,'E');b.rejected(x,e,reason='head_time_phase');y=dict(x,expectedHead='2')
        # Sólo se admite la nueva cabeza, no otros cambios del comando.
        bad=copy.deepcopy(y);bad['lines'][0].update(amount='4',recognizedQuanta='24');b.rejected(bad,e,reason='consent_binding')
        b.rejected(dict(y,validUntil='12'),e,reason='consent_binding')
        b.rejected(dict(y,requestId='different'),e,reason='consent_binding')
        b.rejected(y,e[:1],reason='consents');b.rejected(y,[e[0],e[0]],reason='consent_binding')
        # El registro sigue exigiendo cabeza vigente. Los grants se verifican al ejecutar.
        b.consent(x,'auth','-stale',error='P0001')
        receipt=b.apply(y,e);checkpoint(p)
        ev=b.trace(p,3)['evidence'];require(len(ev)==2 and all(z['consentedHead']=='1' and len(z['settlementBinding'])==64 for z in ev) and ev[0]['settlementBinding']==ev[1]['settlementBinding'],'evidencia del rebase')
        require(b.apply(y,e)==receipt,'idempotencia');b.rejected(dict(y,expectedHead='3',requestId='replay'),e)
        p='REVOKED';config=setup(p,v);x=order(p);e=ids(x);valuation(p,config,'E')
        sql("DELETE FROM gf_fin.scope_grant WHERE workspace_id='W' AND login_name='c_auth' AND capability='Consent' AND actor_id='auth';")
        b.rejected(dict(x,expectedHead='2'),e,reason='consent_revoked')
        sql("INSERT INTO gf_fin.scope_grant VALUES ('W','c_auth','Consent','auth');")
        print('PASS 12A SQL 2 cambio ajeno, rebase exclusivo, vigencia, revocación, replay y checkpoint',flush=True)
        p='RULE';config=setup(p,v);x=order(p);e=ids(x)
        rule=copy.deepcopy(next(r for r in config['rules'] if r['ruleId']=='ceiling'));rule.update(version='2',evidenceId='rule-new',validFrom='9');rule['formula']['cap']='90'
        base=next(z for z in config['bases'] if z['baseId']==rule['baseId'] and z['version']==rule['baseVersion'])
        b.execute(b.command(p,'ReviseRule',1,9,targetId='ceiling',after={'rule':rule,'base':base}),['uni','partner'])
        y=dict(x,expectedHead='2');b.rejected(y,e,reason='consent_binding');b.apply(y,ids(y,'-fresh'));checkpoint(p)
        print('PASS 12A SQL 3 regla pertinente modificada exige nuevo consentimiento',flush=True)
        p='VALUATION';config=setup(p,v);x=order(p);e=ids(x);valuation(p,config,'N');b.rejected(dict(x,expectedHead='2'),e,reason='need_binding')
        print('PASS 12A SQL 4 valoración pertinente sustituida',flush=True)
        p='LEGACY';b.setup(p);b.funds(p,'I1',amount=20);x=order(p);e=ids(x);b.funds(p,'I2',head=1,amount=1,i='C2')
        y=dict(x,expectedHead='2');b.rejected(y,e,reason='consent_binding');b.apply(y,ids(y,'-fresh'))
        require(b.obs(p)['capital']['disbursed']=='5','perfil histórico exacto')
        print('PASS 12A SQL 5 perfil histórico mantiene cabeza consentida exacta',flush=True)
    print('PASS 12A SQL 5/5 grupos consentimiento; no aceptación de producción',flush=True)
if __name__=='__main__':main()
