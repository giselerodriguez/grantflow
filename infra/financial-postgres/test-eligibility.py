#!/usr/bin/env python3
"""CORE-12A: prueba dirigida de 005 en servidor real desechable; sin campañas anteriores."""
import copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('runtime',Path(__file__).with_name('test-final.py'))
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
b=f.b;cap=f.cap;sql=f.sql;call=f.call;require=f.require

def main():
    out=cap.run(['node','--input-type=module','-e',"import {postgresEligibilityVector} from './off-chain/conformance/eligibility-vector.mjs';console.log(JSON.stringify(postgresEligibilityVector(),(_,v)=>typeof v==='bigint'?String(v):v));"])
    require(out.returncode==0,'corpus: '+out.stderr[:1000]);v=json.loads(out.stdout);p='ELIG'
    with f.isolated():
        sql((ROOT/'infra/financial-postgres/005_eligibility.sql').read_text())
        require(call('open_capital_project_v2',v['opening'],'fin_c')['status']=='Configured','apertura')
        call('configure_terms',v['config'],'fin_c')
        # Ingreso de activo incorrecto rechazado desde acreditación; sin efectos.
        wrong=cap.proof('I-wrong',20,p=p,ref='ELIG-wrong');cap.accredit(wrong,error='P0001')
        proof=cap.proof('I1',20,p=p,ref='ELIG-I1');proof['assetId']=v['opening']['assetId'];cap.accredit(proof)
        cap.apply(cap.command('I1',head=0,version=0,amount=20,p=p))
        require(b.obs(p)['capital']['assetId']==v['opening']['assetId'],'activo explícito')
        old=b.order(p,1,amount=5,version=1,at=10,order_id='O-N');b.execute(old,['auth','uni'])
        print('PASS 12A SQL 1 activo genérico y conservación inicial',flush=True)
        after=dict(version='2',evidenceId='AG2',validFrom='0',validUntil='100',totalLimit='100',categories=[dict(categoryId='health',limit='100'),dict(categoryId='education',limit='30')],relations=[dict(needId='N',limit='100'),dict(needId='E',limit='30')])
        wrong=b.command(p,'ReviseAgreement',2,11,targetId='A',after=after);b.rejected(wrong,reason='scope_change')
        x=b.command(p,'ReviseEligibility',2,11,targetId='A',after=after)
        bad=[b.consent(x,a,'-delegate') for a in ('rep-uni','rep-partner')];b.rejected(x,bad,reason='consent_binding')
        ids=[b.consent(x,a) for a in ('uni','partner')];b.rejected(x,ids[:1],reason='consents')
        b.rejected(x,[ids[0],ids[0]],reason='consent_binding')
        for mut in ('remove','limit','need','duplicate','total'):
            q=copy.deepcopy(x);q['requestId']='bad-'+mut
            if mut=='remove':q['after']['categories'].pop(0)
            elif mut=='limit':q['after']['relations'][0]['limit']='99'
            elif mut=='need':q['after']['relations'][1]['needId']='missing'
            elif mut=='duplicate':q['after']['relations'].append(q['after']['relations'][1])
            else:q['after']['totalLimit']='101'
            b.rejected(q,ids)
        require(sql("SELECT count(*) FROM gf_fin.version_evidence WHERE workspace_id='W' AND project_id='ELIG' AND evidence_id='AG2';")=='0','rechazo no reserva bundle')
        before=b.obs(p);receipt=b.apply(x,ids);mid=b.obs(p)
        require(mid['capital']['commitments']==before['capital']['commitments'],'capital sin cambios')
        require(mid['terms']['agreements'][0]['spent']=='30' and mid['terms']['agreements'][0]['version']=='2','acumulados y versión')
        cats={z['categoryId']:z for z in mid['terms']['categories']};rels={z['needId']:z for z in mid['terms']['relations']}
        require(cats['health']['spent']==rels['N']['spent']=='30' and cats['education']['spent']==rels['E']['spent']=='0','histórico y nuevos ámbitos')
        require(b.apply(x,ids)==receipt,'idempotencia');b.rejected(dict(x,requestId='replay',expectedHead='3'),ids)
        print('PASS 12A SQL 2 facultades separadas, consentimiento directo, replay y acumulados',flush=True)
        # La proyección usa observación SQL real y el AE existente, sin autorizar pagos.
        obs=f.planning(p);req=dict(workspaceId='W',projectId=p,requestId='O-E',executorId='executor',orderId='O-E',at='12',validUntil='13',selection=['E'])
        js="""import {readFileSync} from 'node:fs';import {prepareFinancialAllocation} from './off-chain/application/financial-planning-v2.mjs';const {o,r}=JSON.parse(readFileSync(0,'utf8'));r.at=BigInt(r.at);r.validUntil=BigInt(r.validUntil);console.log(JSON.stringify(prepareFinancialAllocation(o,r),(_,v)=>typeof v==='bigint'?String(v):v));"""
        out=cap.run(['node','--input-type=module','-e',js],json.dumps(dict(o=obs,r=req)));require(out.returncode==0,'AE: '+out.stderr[:1000]);plan=json.loads(out.stdout)
        require(plan['status']=='PreparedFinancialProposal' and plan['plan']['recognizedTotal']=='30' and plan['plan']['unitSemantics']['capital']==v['opening']['assetId'] and plan['effectiveAuthorization'] is False,'proyección')
        o=plan['command'];b.rejected(o,reason='consents');partial=copy.deepcopy(o);partial['requestId']='partial';partial['lines'][0].update(amount='4',recognizedQuanta='24');b.rejected(partial)
        b.execute(o,plan['consentActors']);z=b.obs(p);c=z['capital'];a=z['terms']['agreements'][0];cats={x['categoryId']:x for x in z['terms']['categories']};ns={x['needId']:x for x in z['terms']['needs']}
        actual={k:c[k] for k in ('capital','disbursed','remaining','recognized')};actual.update(agreementSpent=a['spent'],healthSpent=cats['health']['spent'],educationSpent=cats['education']['spent'],oldPaid=ns['N']['paid'],newPaid=ns['E']['paid']);require(actual==v['expected'],'checkpoint independiente '+str(actual));require(int(c['capital'])==int(c['disbursed'])+int(c['returned'])+int(c['remaining']),'conservación')
        require(b.trace(p,2)['effects']['lines'][0]['recognizedQuanta']=='30','reconocimiento histórico')
        print('PASS 12A SQL 3 AE/GM/SP, FULL_REQUIRED y checkpoint económico común',flush=True)
        # La facultad ordinaria de máximos sigue operativa sobre los ámbitos ya autorizados.
        maximum=copy.deepcopy(after);maximum.update(version='3',evidenceId='AG3',totalLimit='65')
        change=b.command(p,'ReviseAgreement',4,13,targetId='A',after=maximum);b.execute(change,['rep-uni','rep-partner'])
        require(b.obs(p)['terms']['agreements'][0]['spent']=='60' and b.obs(p)['terms']['agreements'][0]['totalLimit']=='65','revisión ordinaria')
        # Perfil histórico no se promueve ni adquiere la nueva transición.
        bad_open=dict(v['opening'],projectId='LEGACY-INVALID');call('open_capital_project',bad_open,'fin_c','23514')
        b.setup('LEGACY');old=b.command('LEGACY','ReviseEligibility',0,1,targetId='A',after=after);b.rejected(old,reason='eligibility_profile_or_project')
        print('PASS 12A SQL 4 rechazo de nueva transición en perfil histórico',flush=True)
    print('PASS 12A SQL 4/4 grupos dirigidos; no aceptación de producción',flush=True)
if __name__=='__main__':main()
