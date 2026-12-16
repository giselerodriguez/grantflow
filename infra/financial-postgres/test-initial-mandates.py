#!/usr/bin/env python3
"""Constitución del perfil sucesor: PostgreSQL real descartable, sin repetir campañas."""
import copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('mandates',Path(__file__).with_name('test-agreement-mandates.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
f=m.f;b=m.b;cap=m.cap;sql=m.sql;call=m.call;require=m.require

def vector(kind='empty'):
    r=cap.run(['node','--input-type=module','-e',f"import {{postgresInitialMandatesVector}} from './off-chain/conformance/initial-mandates-vector.mjs';console.log(JSON.stringify(postgresInitialMandatesVector('{kind}'),(_,v)=>typeof v==='bigint'?String(v):v));"])
    require(r.returncode==0,'corpus '+r.stderr[:1000]);return json.loads(r.stdout)
def opening(p,v,legacy=False):
    o=copy.deepcopy(v['opening']);c=copy.deepcopy(v['config']);o['projectId']=c['projectId']=p
    if legacy:o['assetId']='lovelace'
    call('open_capital_project' if legacy else 'open_capital_project_v2',o,'fin_c');return c

def configured(p,v):
    c=opening(p,v);r=call('configure_terms',c,'fin_c');require(r['status']=='Configured' and r['head']=='0','constitución sin transición');return c

def pending(p):
    cond=f"workspace_id='W' AND project_id={b.literal(p)}"
    return sql(f"SELECT terms_ready::text||'|'||head::text||'|'||(SELECT count(*) FROM gf_fin.revision_policy WHERE {cond})||'|'||(SELECT count(*) FROM gf_fin.genesis_terms WHERE {cond}) FROM gf_fin.project WHERE {cond};")

def main():
    empty=vector();partial=vector('partial');multi=vector('multiple');legacy=vector('legacy');old=copy.deepcopy(legacy);del old['config']['revisionPolicies'][0]['requiredParties']
    with f.isolated():
        for n in ('005_eligibility.sql','006_settlement_consent.sql','007_eligibility_status.sql','008_agreement_mandates.sql','009_consent_lifecycle.sql','010_partitionable.sql'):sql((ROOT/'infra/financial-postgres'/n).read_text())
        p='BEFORE';configured(p,old);before=b.obs(p);gen=sql(f"SELECT gf_fin.read_genesis('W','{p}');",'fin_r')
        sql((ROOT/'infra/financial-postgres/011_initial_mandates.sql').read_text());require(before==b.obs(p) and gen==sql(f"SELECT gf_fin.read_genesis('W','{p}');",'fin_r'),'migración cambió histórico')
        print('PASS 12A SQL 1 migración conserva historia, configuración anterior y permisos',flush=True)
        p='EMPTY-INITIAL';c=configured(p,empty);require(m.policy(p)['grants']==[] and m.policy(p)['requiredParties']==['uni','partner'],'titulares explícitos sin grants');require(b.obs(p)['terms']['head']=='0','sin cabeza artificial');require(json.loads(sql(f"SELECT gf_fin.read_genesis('W','{p}');",'fin_r'))['revisionPolicies']==c['revisionPolicies'],'génesis preservado');b.rejected(m.expand(p,1),reason='revision_policy');x=m.expand(p,1,False);ids=m.evidence(x,m.OWNERS);b.rejected(x,ids[:1],reason='consents');b.apply(x,ids);require(b.obs(p)['capital']['capital']=='0','revisión creó capital')
        print('PASS 12A SQL 2 titulares sin mandatos, vía directa y consentimiento íntegro',flush=True)
        p='PARTIAL-INITIAL';configured(p,partial);b.rejected(m.expand(p,1),reason='revision_policy')
        p='MULTI-INITIAL';configured(p,multi);require(len(m.policy(p)['grants'])==4,'facultades simultáneas');b.execute(m.expand(p,1),m.DELEGATES);b.rejected(m.maximum(p,2),reason='revision_policy');b.execute(m.status(p,2),m.DELEGATES);require(b.obs(p)['terms']['eligibilityRestrictions'][0]['disabledNeeds']==['N'],'restricción separada');require(b.obs(p)['capital']['capital']=='0','sin capital artificial')
        print('PASS 12A SQL 3 mandatos parciales y múltiples desde génesis; separación de facultades',flush=True)
        for i,change in enumerate(('version','rule','funder','duplicate_party','unknown_party','unknown_action','duplicate_grant','duplicate_actor','duplicate_policy')):
            p='BAD-'+str(i);c=opening(p,multi);q=c['revisionPolicies'][0];err='P0001'
            if change=='version':q['version']='2'
            elif change=='rule':c['rules'][0]['version']='2'
            elif change=='funder':q['requiredParties']=['partner']
            elif change=='duplicate_party':q['requiredParties'].append('uni')
            elif change=='unknown_party':q['grants'][0]['partyId']='other'
            elif change=='unknown_action':q['grants'][0]['action']='ReviseDelegation'
            elif change=='duplicate_grant':q['grants'][1]['grantId']=q['grants'][0]['grantId'];err='23505'
            elif change=='duplicate_actor':q['grants'][1]['actorId']=q['grants'][0]['actorId'];err='23505'
            else:
                c['agreements'].append(dict(agreementId='B',funderId='uni',evidenceId='AG-B',validFrom='0',validUntil='100',totalLimit='100'));c['categories'].append(dict(agreementId='B',categoryId='health',limit='100'));c['revisionPolicies'].append(dict(copy.deepcopy(q),agreementId='B'))
            before=pending(p);call('configure_terms',c,'fin_c',err);require(before==pending(p)=='false|0|0|0','rollback configuración '+change)
        p='LEGACY-INITIAL';c=opening(p,empty,True);call('configure_terms',c,'fin_c','P0001');require(pending(p)=='false|0|0|0','v1 no admite formato explícito');c=copy.deepcopy(old['config']);c['projectId']=p;require(call('configure_terms',c,'fin_c')['status']=='Configured','ruta v1');require('requiredParties' not in m.policy(p),'v1 sin reinterpretar')
        p='NO-AUTH';c=opening(p,multi);call('configure_terms',c,'outsider','42501');require(pending(p)=='false|0|0|0','acceso no autorizado')
        print('PASS 12A SQL 4 rechazo de génesis inválido, rollback, autoridad y perfil histórico',flush=True)
    print('PASS 12A SQL 4/4 grupos constitución; no aceptación de producción',flush=True)
if __name__=='__main__':main()
