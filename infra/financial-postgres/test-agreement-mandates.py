#!/usr/bin/env python3
"""CORE-12A: mandatos económicos por acuerdo. PostgreSQL real descartable."""
import copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('status',Path(__file__).with_name('test-eligibility-status.py'))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
f=s.f;b=s.b;cap=s.cap;sql=s.sql;call=s.call;require=s.require
LIMITS='ReviseAgreementLimits';ELIG='ReviseAgreementEligibility';STATUS='ReviseAgreementEligibilityStatus'
OWNERS=['uni','partner'];DELEGATES=['rep-uni','rep-partner']

def setup(p,v,absent=False):
    opening=copy.deepcopy(v['opening']);config=copy.deepcopy(v['config']);opening['projectId']=config['projectId']=p
    if absent:config['revisionPolicies']=[]
    call('open_capital_project_v2',opening,'fin_c');call('configure_terms',config,'fin_c')
    proof=cap.proof('I1',20,p=p,ref=p+'-I1');proof['assetId']=opening['assetId'];cap.accredit(proof)
    cap.apply(cap.command('I1',head=0,version=0,amount=20,p=p))

def policy(p):
    rows=b.obs(p)['terms']['policies'];return rows[0] if rows else None

def grant(action,party,at,end):return dict(grantId=action+'-'+party,partyId=party,actorId='rep-'+party,action=action,validFrom=str(at),validUntil=str(end))

def mandate(p,actions,at=1,parties=None,end=100):
    z=b.obs(p)['terms'];old=policy(p);parties=(old.get('requiredParties') or [g['partyId'] for g in old['grants']]) if parties is None and old else (['uni'] if parties is None else parties)
    x=dict(agreementId='A',policyId=old['policyId'] if old else 'P-A',version=str(int(old['version'])+1) if old else '1',validFrom=str(at),validUntil=str(end),requiredParties=parties,grants=[grant(a,part,at,end) for a in actions for part in parties])
    return b.command(p,'ReviseDelegation',int(z['head']),at,targetId='A',after=x)

def revoke(p,party,at):
    z=b.obs(p)['terms'];x=copy.deepcopy(policy(p));x.setdefault('requiredParties',[g['partyId'] for g in x['grants']]);x['version']=str(int(x['version'])+1);x['grants']=[g for g in x['grants'] if g['partyId']!=party]
    return b.command(p,'RevokeDelegation',int(z['head']),at,targetId='A',after=x)

def expand(p,at=2,delegated=True):
    z=b.obs(p)['terms'];a=z['agreements'][0];version=str(int(a['version'])+1)
    return b.command(p,'ReviseEligibilityDelegated' if delegated else 'ReviseEligibility',int(z['head']),at,targetId='A',after=dict(version=version,evidenceId='AG'+version,validFrom=a['validFrom'],validUntil=a['validUntil'],totalLimit=a['totalLimit'],categories=[dict(categoryId='health',limit='100'),dict(categoryId='education',limit='30')],relations=[dict(needId='N',limit='100'),dict(needId='E',limit='30')]))

def status(p,at=3,delegated=True,needs=('N',)):
    x=s.status(p,[],list(needs),at);x['operation']='ReviseEligibilityStatusDelegated' if delegated else 'ReviseEligibilityStatus';return x

def evidence(x,actors,suffix=''):return [b.consent(x,a,suffix) for a in actors]

def maximum(p,at,direct=False):return s.maximum(p,at,direct)

def check_capital(p,spent=0,returned=0):
    z=b.obs(p);c=z['capital'];require([c[k] for k in ('capital','disbursed','returned','remaining','recognized')]==list(map(str,[20,spent,returned,20-spent-returned,spent*6])),'conservación');require(z['terms']['agreements'][0]['spent']==str(spent*6),'histórico')

def main():
    r=cap.run(['node','--input-type=module','-e',"import {postgresEligibilityVector} from './off-chain/conformance/eligibility-vector.mjs';console.log(JSON.stringify(postgresEligibilityVector(),(_,v)=>typeof v==='bigint'?String(v):v));"])
    require(r.returncode==0,'corpus '+r.stderr[:1000]);v=json.loads(r.stdout)
    with f.isolated():
        for migration in ('005_eligibility.sql','006_settlement_consent.sql','007_eligibility_status.sql'):sql((ROOT/'infra/financial-postgres'/migration).read_text())
        # Instalación sobre datos reales del candidato previo: no reescribe política ni consentimiento.
        p='MIGRATION';setup(p,v);x=maximum(p,1);ids=evidence(x,DELEGATES);before=b.obs(p)
        sql((ROOT/'infra/financial-postgres/008_agreement_mandates.sql').read_text())
        require(b.obs(p)==before,'migración alteró observación');b.apply(x,ids);check_capital(p)
        sql('SELECT * FROM gf_fin.revision_grant;','fin_r','42501');sql('DELETE FROM gf_fin.revision_grant;','fin_w','42501')
        sql("SELECT gf_fin.mandate_actors('W','MIGRATION','A',1,'ReviseAgreementLimits');",'fin_w','42501')
        print('PASS 12A SQL 1 migración preserva mandatos anteriores y permisos',flush=True)
        p='MANDATES';setup(p,v);x=mandate(p,[LIMITS,ELIG]);ids=evidence(x,OWNERS)
        b.rejected(x,evidence(x,DELEGATES,'-delegates'),reason='consent_binding');b.rejected(x,ids[:1],reason='consents')
        for i,change in enumerate(('party','identity','version','action','actor','grant','window')):
            q=copy.deepcopy(x);q['requestId']='invalid-'+change
            if change=='party':q['after']['requiredParties']=['uni']
            elif change=='identity':q['after']['policyId']='other'
            elif change=='version':q['after']['version']='3'
            elif change=='action':q['after']['grants'][0]['action']='ReviseDelegation'
            elif change=='actor':q['after']['grants'][1]['actorId']=q['after']['grants'][0]['actorId']
            elif change=='grant':q['after']['grants'][1]['grantId']=q['after']['grants'][0]['grantId']
            else:q['after']['grants'][0]['validUntil']='101'
            b.rejected(q,ids)
        receipt=b.apply(x,ids);require(b.apply(x,ids)==receipt,'idempotencia');require(set(policy(p)['requiredParties'])==set(OWNERS),'titulares')
        require(len(policy(p)['grants'])==4,'facultades coexistentes');check_capital(p)
        print('PASS 12A SQL 2 política consentida; titulares, facultades, identidades y ventanas',flush=True)
        # No se puede aplicar una revisión directa con evidencia de delegados.
        y=expand(p);bad=expand(p,delegated=False);b.rejected(bad,evidence(bad,DELEGATES,'-bad'),reason='consent_binding')
        b.execute(y,DELEGATES);b.rejected(status(p),reason='revision_policy');b.execute(maximum(p,3),DELEGATES)
        x=mandate(p,[STATUS],4);b.execute(x,OWNERS);x=status(p,5);b.execute(x,DELEGATES)
        require(b.obs(p)['terms']['eligibilityRestrictions']==[dict(agreementId='A',disabledCategories=[],disabledNeeds=['N'])],'restricción delegada')
        b.rejected(maximum(p,6),reason='revision_policy');b.rejected(s.order(p,at=6),reason='ineligible')
        b.execute(status(p,6,needs=()),DELEGATES);b.execute(s.order(p,'E',7,'O-E'),['auth','uni']);check_capital(p,5)
        print('PASS 12A SQL 3 separación de facultades, rehabilitación y liquidación independiente',flush=True)
        p='REVOKE';setup(p,v);b.execute(mandate(p,[ELIG,STATUS]),OWNERS);old=expand(p,5);old_ids=evidence(old,DELEGATES)
        x=revoke(p,'uni',2);ids=evidence(x,['uni']);wrong=copy.deepcopy(x);wrong['after']['grants']=[];b.rejected(wrong,ids,reason='mandate_revocation')
        wrong=copy.deepcopy(x);wrong['after']['grants'][0]['actorId']='rep-new';b.rejected(wrong,ids,reason='mandate_revocation')
        b.rejected(x,evidence(x,['partner'],'-wrong'),reason='consent_binding');b.apply(x,ids)
        require(policy(p)['requiredParties']==['uni','partner'],'revocación no elimina titulares');require(all(g['partyId']=='partner' for g in policy(p)['grants']),'revocación propia')
        b.rejected(expand(p,5),reason='revision_policy');b.execute(mandate(p,[ELIG,STATUS],3),OWNERS)
        fresh=expand(p,5);b.rejected(fresh,old_ids,reason='consent_binding');b.apply(fresh,evidence(fresh,DELEGATES,'-fresh'));check_capital(p)
        print('PASS 12A SQL 4 revocación unilateral; reotorgar no revive evidencia anterior',flush=True)
        p='ABSENT';setup(p,v,True);x=mandate(p,[LIMITS]);bad=mandate(p,[LIMITS],parties=OWNERS);b.rejected(bad,reason='party_change');b.execute(x,['uni']);b.execute(maximum(p,2),['rep-uni']);b.execute(revoke(p,'uni',3),['uni']);b.rejected(maximum(p,4),reason='revision_policy');b.execute(maximum(p,4,True),['uni']);check_capital(p)
        p='EMPTY';setup(p,v);b.execute(mandate(p,[]),OWNERS);require(policy(p)['grants']==[],'sin mandatos');x=expand(p,2,False);ids=evidence(x,OWNERS);b.rejected(x,ids[:1],reason='consents');b.apply(x,ids);head=int(b.obs(p)['terms']['head']);b.apply(b.command(p,'RetireCommitment',head,30,commitmentId='C'));check_capital(p,0,20)
        print('PASS 12A SQL 5 constitución, ausencia de delegación, vía directa y recuperación',flush=True)
        p='EXPIRED';setup(p,v);x=mandate(p,[ELIG],end=10);x['after']['grants'][0]['validUntil']='4';b.execute(x,OWNERS);b.rejected(expand(p,4),reason='revision_policy');b.rejected(expand(p,10),reason='revision_policy');b.execute(revoke(p,'uni',11),['uni']);require(policy(p)['validUntil']=='10','revocar no renueva');b.execute(expand(p,12,False),OWNERS);check_capital(p)
        p='LEGACY';b.setup(p);x=mandate(p,[ELIG]);b.rejected(x);b.rejected(status(p),reason='eligibility_status_profile_or_project');b.rejected(revoke(p,'uni',2),reason='revision_project');check=b.obs(p);require(check['terms']['policies'][0].get('requiredParties') is None,'perfil histórico intacto')
        print('PASS 12A SQL 6 vigencias, concesión parcial y rechazo de nuevas facultades en perfil histórico',flush=True)
    print('PASS 12A SQL 6/6 grupos mandatos; no aceptación de producción',flush=True)
if __name__=='__main__':main()
