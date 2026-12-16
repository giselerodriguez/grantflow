#!/usr/bin/env python3
"""CORE-12A: compromiso compartido, migración 012 y escenarios nuevos en SQL real."""
import concurrent.futures, copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('partition_tests',Path(__file__).with_name('test-partitionable.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
f=m.f;b=m.b;cap=m.cap;sql=m.sql;call=m.call;require=m.require

def install(name):sql((ROOT/'infra/financial-postgres'/name).read_text())
def setup(p,n=2,amount=10,limit=200):
    v=m.vector(n,limit);opening=copy.deepcopy(v['opening']);config=copy.deepcopy(v['config']);opening['projectId']=config['projectId']=p
    call('open_capital_project_v2',opening,'fin_c');call('configure_terms',config,'fin_c')
    income(p,'I-C',amount,0,0,0,opening['assetId'])
def income(p,e,amount,h,version,at,asset):
    proof=cap.proof(e,amount,p=p,i='C',ref=p+'-'+e,at=at);proof['assetId']=asset;cap.accredit(proof)
    cap.apply(cap.command(e,head=h,version=version,amount=amount,p=p,i='C',at=at))
def manifest(p,needs,amount,groups=None):
    z=b.obs(p);c=z['capital'];t=z['terms'];a=t['agreements'][0];co=c['commitments'][0];ns={x['needId']:x for x in t['needs']}
    ls=[]
    for i,nid in enumerate(sorted(needs)):
        n=ns[nid];l=dict(commitmentId='C',needId=nid,recipientId=n['recipientId'],amount=str(amount),recognizedQuanta=str(6*amount),commitmentVersion=co['version'],agreementVersion=a['version'],agreementEvidenceId=a['evidenceId'],valuationVersion=n['valuation']['version'],valuationEvidenceId=n['valuation']['evidenceId'],authorizationVersion=n['authorization']['version'],authorizationEvidenceId=n['authorization']['evidenceId'])
        ls.append(dict(partition=str(groups[i] if groups is not None else i),line=l))
    return dict(profile='dual-adaptive/v2',scopeId='W',projectId=p,unitId=c['unitId'],assetId=c['assetId'],at='10',validUntil='11',rateVersion=t['rate']['version'],rateEvidenceId=t['rate']['evidenceId'],atomicity='Partitionable',lines=ls)
def check(p,capital,spent,returned,left,recognized,version):
    m.check(p,[capital,spent,returned,left,recognized]);z=b.obs(p)['capital'];require(len(z['commitments'])==1,'un compromiso');c=z['commitments'][0];require(c['version']==str(version) and c['recognized']==str(recognized),'versión y reconocimiento de compromiso')
def selections(mp,h=1):return [m.selection(mp,i,h) for i in range(2)]
def with_head(q,h):return dict(q,expectedHead=str(h))
def receipt_version(r,base,actual):
    for l in r['effects']['lines']:
        require(l['commitmentVersion']==str(base),'base consentida preservada');require(l['commitmentBefore'].get('version',l['commitmentVersion'])==str(actual),'versión efectiva')
def ordinary(p,mp,h,need):
    line=manifest(p,[need,'N03'],1)['lines'][0]['line'];require(line['needId']==need,'fixture de línea')
    x=m.atomic(m.selection(mp,0,h));x.update(requestId='outside',orderId='outside',lines=[line]);return b.execute(x,['auth','uni'])

def main():
    with f.isolated():
        for name in ('005_eligibility.sql','006_settlement_consent.sql','007_eligibility_status.sql','008_agreement_mandates.sql','009_consent_lifecycle.sql','010_partitionable.sql','011_initial_mandates.sql'):install(name)
        p='OLDPART';m.setup(p,m.vector());mp=m.manifest(p);q0,q1=selections(mp,2);ids0=m.evidence(q0,'old0');ids1=m.evidence(q1,'old1');before=b.obs(p);pr=m.progress(mp)
        install('012_shared_partition_commitment.sql');require(b.obs(p)==before and m.progress(mp)==pr,'migración conserva historia y manifiesto');r=m.apply(q0,ids0);require(m.apply(q0,ids0)==r,'retry exacto previo');m.apply(with_head(q1,3),ids1);m.check(p,[20,10,0,10,60]);
        for role in ('fin_w','c_auth','fin_r'):sql("SELECT gf_fin.partition_commitment_versions('W','OLDPART','{}');",role,'42501')
        print('PASS 12A SQL 1 migración conserva consentimientos y manifiestos anteriores; helper privado',flush=True)
        for first in (0,1):
            p='SHARE'+str(first);setup(p);mp=manifest(p,['N','E'],5);qs=selections(mp);require(m.pid(mp)==m.js_id(mp),'identidad JS/Python');d=json.loads(sql(f'SELECT gf_fin.partition_descriptor({b.jsonarg(mp)});'));require(d==dict(planId=m.pid(mp),childCount=2),'identidad SQL independiente');ids=[m.evidence(q,'share'+str(i)) for i,q in enumerate(qs)];r=m.apply(qs[first],ids[first]);receipt_version(r,1,1);check(p,10,5,0,5,30,2);other=1-first;r2=m.apply(with_head(qs[other],2),ids[other]);receipt_version(r2,1,2);check(p,10,10,0,0,60,3);require(m.apply(with_head(qs[other],2),ids[other])==r2,'retry exacto hijo rebased');require(len(m.progress(mp)['applied'])==2,'conciliación')
        p='LATE';setup(p);mp=manifest(p,['N','E'],5);q0,q1=selections(mp);m.apply(q0,m.evidence(q0,'late0'));q1=with_head(q1,2);m.apply(q1,m.evidence(q1,'late1'));check(p,10,10,0,0,60,3)
        print('PASS 12A SQL 2 compromiso compartido, ambos órdenes, consentimiento previo y posterior, trazabilidad y retry',flush=True)
        for p,amount,limit in [('BALANCE',5,100),('MAXIMUM',10,40)]:
            setup(p,amount=amount,limit=limit);mp=manifest(p,['N','E'],5);q0,q1=selections(mp);ids0=m.evidence(q0,'lim0');ids1=m.evidence(q1,'lim1');m.apply(q0,ids0);m.reject(with_head(q1,2),ids1);check(p,amount,5,0,amount-5,30,2);b.apply(b.command(p,'RetireCommitment',2,30,commitmentId='C'));check(p,amount,5,amount-5,0,30,3);require(len(m.progress(mp)['applied'])==1,'recuperación no inventa efectos')
        print('PASS 12A SQL 3 saldo, máximo compartido y recuperación sin reserva global',flush=True)
        for p in ('OUTSIDE','EXPAND'):
            setup(p,17,10);mp=manifest(p,['N00','N01'],1);q0,q1=selections(mp);ids0=m.evidence(q0,'out0');ids1=m.evidence(q1,'out1');m.apply(q0,ids0)
            if p=='OUTSIDE':ordinary(p,mp,2,'N02');check(p,10,2,0,8,12,3)
            else:income(p,'I-more',1,2,2,10,mp['assetId']);check(p,11,1,0,10,6,3)
            m.reject(with_head(q1,3),ids1);m.register(with_head(q1,3),'auth','stale-new','P0001');require(len(m.progress(mp)['applied'])==1,'no absorbió cambio ajeno')
        p='ATTACK';setup(p);mp=manifest(p,['N','E'],5);bad=copy.deepcopy(mp);bad['lines'][1]['line']['commitmentVersion']='2';m.register(m.selection(bad,0,1),'auth','mixed','P0001');future=copy.deepcopy(mp)
        for row in future['lines']:row['line']['commitmentVersion']='2'
        m.register(m.selection(future,0,1),'auth','future','P0001');q0=m.selection(mp,0,1);ids=m.evidence(q0,'attack');altered=copy.deepcopy(mp);altered['lines'][1]['line'].update(amount='4',recognizedQuanta='24');m.reject(m.selection(altered,0,1),ids);b.rejected(m.atomic(q0),reason='partition_manifest_required');check(p,10,0,0,10,0,1)
        print('PASS 12A SQL 4 gasto ajeno, ampliación, versiones mixtas/futuras y elusión Atomic rechazados',flush=True)
        p='RACESHARE';setup(p);mp=manifest(p,['N','E'],5);qs=selections(mp);ids=[m.evidence(q,'race'+str(i)) for i,q in enumerate(qs)]
        def attempt(i):return cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','fin_w','-d',cap.DB],m.stmt(qs[i],ids[i]))
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:rs=list(pool.map(attempt,range(2)))
        require(sum(r.returncode==0 for r in rs)==1,'un ganador por cabeza');loser=next(i for i,r in enumerate(rs) if r.returncode!=0);require('head_time_phase' in rs[loser].stderr,'conflicto de cabeza');check(p,10,5,0,5,30,2);m.apply(with_head(qs[loser],2),ids[loser]);check(p,10,10,0,0,60,3)
        print('PASS 12A SQL 5 carrera de hijos sobre el mismo compromiso y rebase',flush=True)
        p='SHARE17';setup(p,17,17);mp=manifest(p,['N'+str(i).zfill(2) for i in range(17)],1,[0]*16+[1]);q0,q1=selections(mp);ids0=m.evidence(q0,'large0');ids1=m.evidence(q1,'large1');r0=m.apply(q0,ids0);check(p,17,16,0,1,96,2);r1=m.apply(with_head(q1,2),ids1);check(p,17,17,0,0,102,3);require([len(r['effects']['lines']) for r in (r0,r1)]==[16,1],'16+1');receipt_version(r1,1,2);require(len(m.progress(mp)['applied'])==2,'conciliación final')
        print('PASS 12A SQL 6 liquidación 17 líneas, un compromiso, versión por hijo y checkpoint',flush=True)
    print('PASS 12A SQL 6/6 grupos compromiso compartido; no aceptación de producción',flush=True)
if __name__=='__main__':main()
