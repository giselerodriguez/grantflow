#!/usr/bin/env python3
"""013: grupos económicos sobre PostgreSQL real, aislado; oráculo de importes declarativo."""
import concurrent.futures, copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('shared',Path(__file__).with_name('test-shared-partition.py'))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
m=s.m;f=s.f;b=s.b;cap=s.cap;sql=s.sql;call=s.call;require=s.require

def vector(n=2,all_members=False):
    js=f"import {{postgresJointVector}} from './off-chain/conformance/joint-obligation-vector.mjs';console.log(JSON.stringify(postgresJointVector({n},{str(all_members).lower()}),(_,v)=>typeof v==='bigint'?String(v):v));"
    r=cap.run(['node','--input-type=module','-e',js]);require(r.returncode==0,'corpus: '+r.stderr[:1000]);return json.loads(r.stdout)
def opened(p,n=2,all_members=False):
    v=vector(n,all_members);o=v['opening'];c=v['config'];o['projectId']=c['projectId']=p;call('open_capital_project_v2',o,'fin_c');return o,c
def setup(p,n=2,amount=10,all_members=False):
    o,c=opened(p,n,all_members);call('configure_terms',c,'fin_c');s.income(p,'I-C',amount,0,0,0,o['assetId']);return c
def order(p,mp,h=1,oid='O',lines=None):
    return b.command(p,'Settle',h,10,validUntil='11',atomicity='Atomic',orderId=oid,rateVersion=mp['rateVersion'],rateEvidenceId=mp['rateEvidenceId'],lines=lines if lines is not None else [x['line'] for x in mp['lines']]) | {'requestId':oid}
def checkpoint(p,paid,left,recognized):
    c=b.obs(p)['capital'];t=b.obs(p)['terms'];require([c['disbursed'],c['remaining'],c['recognized']]==list(map(str,[paid,left,recognized])),'checkpoint nominal');require(sum(int(n['paid']) for n in t['needs'])==recognized,'reconocimiento total');require(int(c['capital'])==int(c['disbursed'])+int(c['remaining'])+int(c['returned']),'conservación')
def planning(p,selection,partition=False):
    o=f.planning(p);r=dict(workspaceId='W',projectId=p,requestId='PREP',executorId='executor',orderId='PREP',at='10',validUntil='11',selection=selection)
    js="""import {readFileSync} from 'node:fs';import {prepareFinancialAllocation,preparePartitionedFinancialAllocation} from './off-chain/application/financial-planning-v2.mjs';const {o,r,partition}=JSON.parse(readFileSync(0,'utf8'));r.at=BigInt(r.at);r.validUntil=BigInt(r.validUntil);const a=prepareFinancialAllocation(o,r);let z=a;if(partition){const ls=a.plan.solution.allocations.map(l=>({commitmentId:l.sourceId,needId:l.demandId}));z=preparePartitionedFinancialAllocation(o,r,[ls.slice(0,16),ls.slice(16)]);}console.log(JSON.stringify(z,(_,v)=>typeof v==='bigint'?String(v):v));"""
    x=cap.run(['node','--input-type=module','-e',js],json.dumps(dict(o=o,r=r,partition=partition)));require(x.returncode==0,'planificador '+x.stderr[:1000]);return json.loads(x.stdout)
def main():
    with f.isolated():
        for name in ('005_eligibility.sql','006_settlement_consent.sql','007_eligibility_status.sql','008_agreement_mandates.sql','009_consent_lifecycle.sql','010_partitionable.sql','011_initial_mandates.sql','012_shared_partition_commitment.sql'):s.install(name)
        p='OLDJOINT';s.setup(p,amount=10);mp=s.manifest(p,['E','N'],5);old=order(p,mp,oid='OLD',lines=[mp['lines'][0]['line']]);ids=[b.consent(old,a) for a in ('auth','uni')];before=b.obs(p);pl=f.planning(p)
        s.install('013_joint_obligations.sql');require(b.obs(p)==before and f.planning(p)==pl,'migración modificó lectura antigua');b.apply(old,ids);checkpoint(p,5,5,30)
        for role in ('fin_r','fin_w','c_auth','fin_c'):
            sql("SELECT * FROM gf_fin.joint_member;",role,'42501');sql("SELECT gf_fin.install_joint_groups('W','OLDJOINT','[]');",role,'42501')
        print('PASS 12A SQL 1 migración, consentimiento anterior y permisos privados',flush=True)
        p='INVALIDJOINT';_,c=opened(p);before=b.obs(p)
        variants=[None,[dict(groupId='G',needIds=['E'])],[dict(groupId='G',needIds=['E','E'])],[dict(groupId='G',needIds=['N','E'])],[dict(groupId='G',needIds=['E','missing'])],[dict(groupId='G',needIds=['E','N']),dict(groupId='H',needIds=['E','N'])]]
        for groups in variants:
            bad=copy.deepcopy(c);bad['jointObligations']=groups;call('configure_terms',bad,'fin_c','P0001');require(b.obs(p)==before,'génesis inválido modificó estado')
        bad=copy.deepcopy(c);bad['needs'][0]['coverage']='PARTIAL_ALLOWED';call('configure_terms',bad,'fin_c','P0001');require(b.obs(p)==before,'cobertura inválida')
        call('configure_terms',c,'fin_c');require(b.obs(p)['terms']['jointObligations']==c['jointObligations'] and f.planning(p)['jointObligations']==c['jointObligations'],'lectura contractual');call('configure_terms',c,'fin_c','P0001')
        p='LEGACYJOINT';o=copy.deepcopy(b.V['opening']);c=copy.deepcopy(b.V['config']);o['projectId']=c['projectId']=p;call('open_capital_project',o,'fin_c');call('configure_terms',dict(c,jointObligations=[]),'fin_c','P0001');call('configure_terms',c,'fin_c')
        print('PASS 12A SQL 2 constitución, alcance, solapamiento, rollback y perfil histórico',flush=True)
        p='ATOMICJOINT';setup(p);mp=s.manifest(p,['E','N'],5);partial=order(p,mp,oid='PARTIAL',lines=[mp['lines'][0]['line']]);before=b.obs(p);b.consent(partial,'auth',error='P0001');b.rejected(partial,['fake-auth','fake-uni'],reason='joint_obligation_incomplete');require(b.obs(p)==before,'rechazo sin efectos')
        require(planning(p,['E'])['reason']=='joint_selection_incomplete','selección incompleta');a=planning(p,['E','N']);require(a['status']=='PreparedFinancialProposal' and a['plan']['total']=='10','propuesta conjunta');x=order(p,mp);r=b.execute(x,['auth','uni']);checkpoint(p,10,0,60);require([n['paid'] for n in b.obs(p)['terms']['needs']]==['30','30'],'ambas necesidades');require(len(r['effects']['lines'])==2,'recibo')
        print('PASS 12A SQL 3 selección conjunta y liquidación Atomic; omisión rechazada sin efectos',flush=True)
        p='PARTJOINT';setup(p,17,3);ns=['N00','N01','N02'];split=s.manifest(p,ns,1);m.register(m.selection(split,2,1),'auth','split','P0001');require(m.progress(split) is None,'plan dividido no persistido');omit=s.manifest(p,['N00','N02'],1);m.register(m.selection(omit,0,1),'auth','omitted','P0001');require(m.progress(omit) is None,'plan omitido no persistido')
        mp=s.manifest(p,ns,1,[0,0,1]);q0,q1=s.selections(mp);ids0=m.evidence(q0,'group');ids1=m.evidence(q1,'other');m.apply(q1,ids1);r=m.apply(s.with_head(q0,2),ids0);checkpoint(p,3,0,18);require(len(r['effects']['lines'])==2 and len(m.progress(mp)['applied'])==2,'grupo completo en hijo')
        print('PASS 12A SQL 4 Partitionable: división y omisión rechazadas; hijo conjunto y capital compartido',flush=True)
        p='LARGEJOINT';setup(p,17,17,True);ns=['N'+str(i).zfill(2) for i in range(17)];a=planning(p,ns);require(a['reason']=='atomic_line_limit' and a['plan']['total']=='17','factible no ejecutable');a=planning(p,ns,True);require(a['reason']=='joint_atomic_line_limit' and a['plan']['total']=='17','sin degradación');mp=s.manifest(p,ns,1,[0]*16+[1]);m.register(m.selection(mp,0,1),'auth','too-large','P0001');checkpoint(p,0,17,0);b.apply(b.command(p,'RetireCommitment',1,30,commitmentId='C'));c=b.obs(p)['capital'];require(c['returned']=='17' and c['remaining']=='0','recuperación')
        print('PASS 12A SQL 5 factibilidad de 17 miembros, capacidad Atomic, recuperación sin veto',flush=True)
        p='ZEROJOINT';setup(p);n=next(n for n in b.obs(p)['terms']['needs'] if n['needId']=='N')
        v=dict(n['valuation'],amount='0',version='2',evidenceId='zero-v2',validFrom='9');b.execute(b.command(p,'ReviseValuation',1,9,targetId='N',after=v),['val'])
        mp=s.manifest(p,['E','N'],5);x=order(p,mp,2,'ZERO',lines=[mp['lines'][0]['line']]);ids=[b.consent(x,a) for a in ('auth','uni')]
        v=dict(v,version='3',evidenceId='zero-v3');b.execute(b.command(p,'ReviseValuation',2,9,targetId='N',after=v),['val']);x=dict(x,expectedHead='3');b.rejected(x,ids,reason='consent_binding');fresh=[b.consent(x,a,suffix='-fresh') for a in ('auth','uni')];b.apply(x,fresh);checkpoint(p,5,5,30);require(b.obs(p)['terms']['jointObligations']==[dict(groupId='G',needIds=['E','N'])],'residual cero no elimina miembro')
        print('PASS 12A SQL 6 residual cero, términos vinculados y consentimiento anterior inválido',flush=True)
        p='RACEJOINT';setup(p);mp=s.manifest(p,['E','N'],5);xs=[order(p,mp,oid='race'+str(i)) for i in range(2)];ids=[[b.consent(x,a) for a in ('auth','uni')] for x in xs]
        def attempt(i):return cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','fin_w','-d',cap.DB],f'SELECT gf_fin.apply_transition({b.jsonarg(xs[i])},{b.jsonarg(ids[i])});')
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:rs=list(pool.map(attempt,range(2)))
        require(sum(x.returncode==0 for x in rs)==1,'un ganador');loser=next(i for i,x in enumerate(rs) if x.returncode!=0);b.rejected(dict(xs[loser],expectedHead='2'),ids[loser]);checkpoint(p,10,0,60)
        print('PASS 12A SQL 7 carrera de órdenes conjuntas, un ganador y conservación',flush=True)
    print('PASS 12A SQL 7/7 grupos obligaciones conjuntas; no aceptación de producción',flush=True)
if __name__=='__main__':main()
