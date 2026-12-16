#!/usr/bin/env python3
"""CORE-12A: restricciones y revisión directa. PostgreSQL aislado; no repite campañas."""
import copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('runtime',Path(__file__).with_name('test-final.py'))
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
b=f.b;cap=f.cap;sql=f.sql;call=f.call;require=f.require

def setup(project,v,policy='present'):
    opening=copy.deepcopy(v['opening']);config=copy.deepcopy(v['config']);opening['projectId']=config['projectId']=project
    config['categories'].append(dict(agreementId='A',categoryId='education',limit='30'))
    config['relations'].append(dict(agreementId='A',needId='E',categoryId='education',limit='30'))
    if policy=='absent':config['revisionPolicies']=[]
    elif policy=='expired':
        for x in config['revisionPolicies']:
            x['validUntil']='11'
            for g in x['grants']:g['validUntil']='11'
    call('open_capital_project_v2',opening,'fin_c');call('configure_terms',config,'fin_c')
    proof=cap.proof('I1',20,p=project,ref=project+'-I1');proof['assetId']=opening['assetId'];cap.accredit(proof)
    cap.apply(cap.command('I1',head=0,version=0,amount=20,p=project))

def order(project,need='N',at=10,order_id='O1',amount=5):
    z=b.obs(project);c=z['capital']['commitments'][0];a=z['terms']['agreements'][0];n=next(x for x in z['terms']['needs'] if x['needId']==need)
    l=dict(commitmentId=c['commitmentId'],needId=need,recipientId=n['recipientId'],amount=str(amount),recognizedQuanta=str(amount*6),commitmentVersion=c['version'],agreementVersion=a['version'],agreementEvidenceId=a['evidenceId'],valuationVersion=n['valuation']['version'],valuationEvidenceId=n['valuation']['evidenceId'],authorizationVersion=n['authorization']['version'],authorizationEvidenceId=n['authorization']['evidenceId'])
    return dict(b.order(project,int(z['terms']['head']),at=at,order_id=order_id,lines=[l]),requestId=order_id)

def status(project,cats,needs,at):
    z=b.obs(project)['terms'];a=z['agreements'][0];v=str(int(a['version'])+1)
    return b.command(project,'ReviseEligibilityStatus',int(z['head']),at,targetId='A',after=dict(version=v,evidenceId='AG'+v,validFrom=a['validFrom'],validUntil=a['validUntil'],disabledCategories=cats,disabledNeeds=needs))

def maximum(project,at,direct=False):
    z=b.obs(project)['terms'];a=z['agreements'][0];v=str(int(a['version'])+1)
    cats=[dict(categoryId=x['categoryId'],limit='120' if x['categoryId']=='health' else x['limit']) for x in z['categories']]
    rels=[dict(needId=x['needId'],limit='120' if x['needId']=='N' else x['limit']) for x in z['relations']]
    return b.command(project,'ReviseAgreementDirect' if direct else 'ReviseAgreement',int(z['head']),at,targetId='A',after=dict(version=v,evidenceId='AG'+v,validFrom=a['validFrom'],validUntil=a['validUntil'],totalLimit=a['totalLimit'],categories=cats,relations=rels))

def planned(project,at,selection=()):
    o=f.planning(project);req=dict(workspaceId='W',projectId=project,requestId='plan-'+str(at),executorId='executor',orderId='plan-'+str(at),at=str(at),validUntil=str(at+1),selection=list(selection))
    js="""import {readFileSync} from 'node:fs';import {prepareFinancialAllocation} from './off-chain/application/financial-planning-v2.mjs';const {o,r}=JSON.parse(readFileSync(0,'utf8'));r.at=BigInt(r.at);r.validUntil=BigInt(r.validUntil);console.log(JSON.stringify(prepareFinancialAllocation(o,r),(_,v)=>typeof v==='bigint'?String(v):v));"""
    r=cap.run(['node','--input-type=module','-e',js],json.dumps(dict(o=o,r=req)));require(r.returncode==0,'planificación '+r.stderr[:1000]);return json.loads(r.stdout)

def direct_ids(p,suffix=''):
    return [b.consent(p,a,suffix) for a in ('uni','partner')]

def check(p,capital,disbursed,returned,remaining,recognized,health,education):
    z=b.obs(p);c=z['capital'];t=z['terms'];a=t['agreements'][0];cats={x['categoryId']:x for x in t['categories']};rels={x['needId']:x for x in t['relations']};ns={x['needId']:x for x in t['needs']}
    actual=[c[k] for k in ('capital','disbursed','returned','remaining','recognized')]+[a['spent'],cats['health']['spent'],cats['education']['spent'],rels['N']['spent'],rels['E']['spent'],ns['N']['paid'],ns['E']['paid']]
    expected=list(map(str,[capital,disbursed,returned,remaining,recognized,recognized,health,education,health,education,health,education]));require(actual==expected,'checkpoint económico '+str(actual));require(capital==disbursed+returned+remaining,'conservación')

def main():
    out=cap.run(['node','--input-type=module','-e',"import {postgresEligibilityVector} from './off-chain/conformance/eligibility-vector.mjs';console.log(JSON.stringify(postgresEligibilityVector(),(_,v)=>typeof v==='bigint'?String(v):v));"])
    require(out.returncode==0,'corpus '+out.stderr[:1000]);v=json.loads(out.stdout)
    with f.isolated():
        for migration in ('005_eligibility.sql','006_settlement_consent.sql'):sql((ROOT/'infra/financial-postgres'/migration).read_text())
        p='STATUS';setup(p,v);o=order(p);old_ids=[b.consent(o,a) for a in ('auth','uni')]
        # La instalación no añade campos a las filas de máximos ni recalcula sellos 006.
        sql((ROOT/'infra/financial-postgres/007_eligibility_status.sql').read_text())
        b.apply(o,old_ids);check(p,20,5,0,15,30,30,0)
        require(b.obs(p)['terms']['eligibilityRestrictions']==[],'restricción inicial vacía');require(f.planning(p)['eligibilityRestrictions']==[],'proyección inicial')
        sql('SELECT * FROM gf_fin.disabled_category;','fin_r','42501');sql('DELETE FROM gf_fin.disabled_need;','fin_w','42501')
        print('PASS 12A SQL 1 migración preserva consentimiento 006 y fronteras de permisos',flush=True)
        # Cambio auténtico, ningún efecto sobre capital o consumos.
        x=status(p,['health'],['N'],11);before=b.obs(p);bad=[b.consent(x,a,'-delegate') for a in ('rep-uni','rep-partner')];b.rejected(x,bad,reason='consent_binding')
        ids=direct_ids(x);b.rejected(x,ids[:1],reason='consents');b.rejected(x,[ids[0],ids[0]],reason='consent_binding')
        for i,(cats,needs) in enumerate([([],[]),(['education','health'],[]),(['missing'],[]),([],['missing']),([],['N','N']),([],['N','E'])]):
            q=status(p,cats,needs,11);q['requestId']='invalid-'+str(i);b.rejected(q,ids)
        altered=copy.deepcopy(x);altered['after']['disabledNeeds']=[];b.rejected(altered,ids,reason='consent_binding')
        receipt=b.apply(x,ids);require(b.apply(x,ids)==receipt,'idempotencia');b.rejected(dict(x,requestId='replay',expectedHead='3'),ids)
        after=b.obs(p);require(after['capital']['commitments']==before['capital']['commitments'],'capital intacto');require(after['terms']['categories']==before['terms']['categories'] and after['terms']['relations']==before['terms']['relations'],'máximos y acumulados intactos')
        require(after['terms']['eligibilityRestrictions']==[dict(agreementId='A',disabledCategories=['health'],disabledNeeds=['N'])],'observación restricciones');check(p,20,5,0,15,30,30,0)
        require(planned(p,12)['status']=='NoAllocation' and planned(p,12,['E'])['status']=='PreparedFinancialProposal','AE excluye destino bloqueado')
        b.rejected(order(p,at=12,order_id='blocked'),reason='ineligible');print('PASS 12A SQL 2 restricción directa, ataques, replay, histórico y proyección',flush=True)
        # Cambiar máximo no altera el conjunto de habilitación.
        m=maximum(p,12);b.execute(m,['rep-uni','rep-partner']);require(next(z for z in b.obs(p)['terms']['categories'] if z['categoryId']=='health')['limit']=='120','máximo revisado');require(planned(p,13)['status']=='NoAllocation','delegado no habilita')
        b.rejected(order(p,at=13,order_id='blocked2'),reason='ineligible')
        y=status(p,[],['N'],13);b.apply(y,direct_ids(y));require(planned(p,14)['status']=='NoAllocation','rehabilitar categoría no habilita necesidad restringida');b.rejected(order(p,at=14,order_id='blocked3'),reason='ineligible')
        z=status(p,[],[],14);b.apply(z,direct_ids(z));require(b.obs(p)['terms']['eligibilityRestrictions']==[],'rehabilitación auténtica');require(planned(p,15)['status']=='PreparedFinancialProposal','AE rehabilitado')
        b.execute(order(p,at=15,order_id='O2'),['auth','uni']);b.execute(order(p,'E',16,'O3'),['auth','uni']);check(p,20,15,0,5,90,60,30)
        require(b.trace(p,2)['effects']['lines'][0]['recognizedQuanta']=='30','recibo histórico intacto')
        print('PASS 12A SQL 3 máximos separados, restauración independiente y conservación final',flush=True)
        # No hay promoción de consentimiento después de rehabilitar.
        p='OLD-CONSENT';setup(p,v);o=order(p,at=15,order_id='old');ids=[b.consent(o,a) for a in ('auth','uni')]
        x=status(p,[],['N'],11);b.apply(x,direct_ids(x));y=status(p,[],[],12);b.apply(y,direct_ids(y));fresh=order(p,at=15,order_id='old');b.rejected(fresh,ids,reason='consent_binding');b.apply(fresh,[b.consent(fresh,a,'-fresh') for a in ('auth','uni')]);check(p,20,5,0,15,30,30,0)
        print('PASS 12A SQL 4 rehabilitación no reactiva consentimiento anterior',flush=True)
        # Vía directa independiente de política vencida o ausente, sin cambiar titulares.
        for policy in ('absent','expired','present'):
            p='DIRECT-'+policy;setup(p,v,policy);m=maximum(p,12,True)
            if policy!='present':b.rejected(maximum(p,12),reason='revision_policy')
            before=b.obs(p);actors=['uni'] if policy=='absent' else ['uni','partner'];ids=[b.consent(m,a) for a in actors]
            if len(ids)>1:b.rejected(m,ids[:1],reason='consents')
            wrong=copy.deepcopy(m);wrong['after']['categories'].append(dict(categoryId='unconsented',limit='1'));b.rejected(wrong,ids,reason='scope_change')
            b.apply(m,ids);after=b.obs(p);require(after['terms']['policies']==before['terms']['policies'],'política intacta');require(next(x for x in after['terms']['relations'] if x['needId']=='N')['limit']=='120','titular directo máximo')
        print('PASS 12A SQL 5 revisión directa con política ausente, vencida o vigente',flush=True)
        # Ninguna restricción impide recuperación vencida; perfil histórico no se promueve.
        p='RECOVERY';setup(p,v);x=status(p,[],['E','N'],11);b.apply(x,direct_ids(x));b.apply(b.command(p,'RetireCommitment',2,30,commitmentId='C'));check(p,20,0,20,0,0,0,0)
        p='LEGACY';b.setup(p);require('eligibilityRestrictions' not in b.obs(p)['terms'] and 'eligibilityRestrictions' not in f.planning(p),'shape v1 preservada')
        x=status(p,[],['N'],11);b.rejected(x,reason='eligibility_status_profile_or_project');b.rejected(maximum(p,12,True),reason='direct_maximum_profile')
        print('PASS 12A SQL 6 retiro vencido sin veto y rechazo de perfil histórico',flush=True)
    print('PASS 12A SQL 6/6 grupos restricciones y máximos directos; no aceptación de producción',flush=True)
if __name__=='__main__':main()
