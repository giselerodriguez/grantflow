#!/usr/bin/env python3
"""CORE-12A: cierre candidato; oráculo literal compartido y pruebas de frontera.
Las inyecciones administrativas NO son historias ejecutadas de 20k/65k actos.
"""
import copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('authority',Path(__file__).with_name('test-authority-continuity.py'))
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
g=a.g;s=a.s;m=a.m;f=a.f;b=a.b;cap=a.cap;sql=a.sql;call=a.call;require=a.require
migrations=sorted((ROOT/'infra/financial-postgres').glob('[0-9][0-9][0-9]_*.sql'))

def usage(p):return json.loads(sql(f"SELECT gf_fin.read_consent_usage('W',{b.literal(p)});",'fin_r'))
def counter(p,**kw):
    assert set(kw)<={'head','pending_consent_count','revision_count','revision_consent_count','settlement_consent_count','rate_revision_count'}
    sql('UPDATE gf_fin.project SET '+','.join(k+'='+str(int(v)) for k,v in kw.items())+f" WHERE workspace_id='W' AND project_id={b.literal(p)};")
def protected(p):return int(sql(f"SELECT protected_pending_count FROM gf_fin.project WHERE workspace_id='W' AND project_id={b.literal(p)};"))
def grantwire(n):
    js=f"import {{grantWire}} from './off-chain/conformance/common-profile-final-vector.mjs';console.log(JSON.stringify(grantWire({n}),(_,v)=>typeof v==='bigint'?String(v):v));"
    r=cap.run(['node','--input-type=module','-e',js]);require(r.returncode==0,'corpus '+r.stderr[:1000]);return json.loads(r.stdout)
def opened(p,v,legacy=False):
    o=copy.deepcopy(v['opening']);c=copy.deepcopy(v['config']);o['projectId']=c['projectId']=p
    if legacy:o['assetId']='lovelace'
    call('open_capital_project' if legacy else 'open_capital_project_v2',o,'fin_c');return c

def expect(p,n,protected_n):
    require(usage(p)['pending']==n and protected(p)==protected_n,'contadores pendientes/protegidos '+p)

def cancel(p,e,actor,role):return call('cancel_consent',dict(workspaceId='W',projectId=p,actorId=actor,evidenceId=e),role)
def trajectory(p):
    g.setup(p,17,4);points=[]
    def snap():
        z=b.obs(p);c=z['capital']['commitments'][0];t=z['terms'];n=t['needs'];ms=a.mandates(p)
        row=[c[k] for k in ('capital','disbursed','returned','remaining','recognized','version')]+[next(x['paid'] for x in n if x['needId']==nid) for nid in ('N00','N01','N02')]+[ms[0]['version'] if ms else '0'];points.append(row)
        require(int(c['capital'])==sum(int(c[k]) for k in ('disbursed','returned','remaining')),'conservación capital')
        require(sum(int(x['paid']) for x in n)==int(c['recognized'])==int(t['agreements'][0]['spent']),'conservación presupuesto')
    snap();a.setmand(p,'AuthorizeSettlement','N02','auth','rep-new',1);snap()
    mp=s.manifest(p,['N00','N01','N02'],1,[0,0,1]);q0,q1=s.selections(mp,a.head(p))
    b.consent(m.atomic(q0),'auth',error='P0001');b.rejected(m.atomic(q0),reason='partition_manifest_required')
    m.register(q1,'rep-new','old-rep');m.register(q1,'uni','old-uni');ids0=m.evidence(q0,'first');m.apply(q0,ids0);snap()
    a.setmand(p,'AuthorizeSettlement','N02','auth',None,10);snap();q1=s.with_head(q1,a.head(p));before=b.obs(p);m.reject(q1,['old-rep','old-uni']);require(b.obs(p)==before,'rechazo diferencial sin efectos')
    m.apply(q1,m.evidence(q1,'fresh'));snap();b.apply(b.command(p,'RetireCommitment',a.head(p),30,commitmentId='C'));snap()
    js="import {sharedExpected} from './off-chain/conformance/common-profile-final-vector.mjs';import {compareScenario} from './off-chain/conformance/common-profile-final-reference.mjs';console.log(JSON.stringify({expected:sharedExpected,reference:compareScenario()}));"
    r=cap.run(['node','--input-type=module','-e',js]);require(r.returncode==0,'Reference '+r.stderr[:1000]);v=json.loads(r.stdout);require(points==v['expected']==v['reference'],'diferencia de trayectoria '+str(points));require(len(m.progress(mp)['applied'])==2,'conciliación hijos');return points

def main():
    with f.isolated():
        for path in migrations:
            if 5<=int(path.name[:3])<=14:s.install(path.name)
        p='MIGRATEFINAL';g.setup(p)
        # Revocación existente con contadores ordinarios, más consentimiento de liquidación previo.
        spec2=importlib.util.spec_from_file_location('agreement',Path(__file__).with_name('test-agreement-mandates.py'));ag=importlib.util.module_from_spec(spec2);spec2.loader.exec_module(ag)
        # Compartir instancia descartable: el import construye una nueva identidad de contenedor.
        ag.b=b;ag.cap=cap;ag.sql=sql;ag.call=call;ag.require=require
        # g.setup conserva una política inicial de máximos; normalizar antes de revocar.
        pol=ag.policy(p);parties=pol.get('requiredParties') or [x['partyId'] for x in pol['grants']]
        b.execute(ag.mandate(p,[ag.LIMITS],parties=parties),parties);b.execute(ag.revoke(p,'uni',2),['uni'])
        before=b.obs(p);old_usage=usage(p);x=a.order(p,'prior');ids=a.evidence(x,['auth','uni']);raw=b.trace(p,3)
        s.install('015_common_profile_conformance.sql');require(b.obs(p)==before and b.trace(p,3)==raw,'migración alteró efectos');require(usage(p)['revisions']==old_usage['revisions']-1 and usage(p)['revisionConsumed']==old_usage['revisionConsumed']-1,'reclasificación revocación');b.apply(x,ids);g.checkpoint(p,10,0,60)
        for role in ('fin_w','fin_r','c_auth'):
            sql("SELECT protected_slot FROM gf_fin.consent;",role,'42501')
            sql("SELECT gf_fin.register_consent_internal_009('{}');",role,'42501')
            sql("SELECT gf_fin.protected_consent_slot('W','X','auth','{}',NULL);",role,'42501')
        print('PASS 12A SQL 1 migración, reclasificación y evidencia anterior preservada',flush=True)
        for n in (8192,8193):
            p='GRANTS'+str(n);c=opened(p,grantwire(n));
            if n==8192:
                call('configure_terms',c,'fin_c');require(sql(f"SELECT count(*) FROM gf_fin.revision_grant WHERE project_id='{p}';")=='8192','cota real')
            else:
                call('configure_terms',c,'fin_c','P0001');require(sql(f"SELECT terms_ready::text FROM gf_fin.project WHERE project_id='{p}';")=='false','rollback frontera')
        print('PASS 12A SQL 2 constitución real de 8192 mandatos; rechazo 8193',flush=True)
        p='HEADV2';g.setup(p);counter(p,head=20000);b.execute(a.order(p),['auth','uni']);require(a.head(p)==20001,'cabeza v2');g.checkpoint(p,10,0,60)
        p='HEADV1';b.setup(p);b.funds(p,'I1',amount=20);counter(p,head=20000);x=b.order(p,20000);ids=b.consent(x,'auth'),b.consent(x,'uni');b.rejected(x,list(ids),reason='head_time_phase');require(a.head(p)==20000,'perfil histórico');
        print('PASS 12A SQL 3 frontera inyectada de cabeza v2 y preservación v1',flush=True)
        p='SATURATION';g.setup(p);a.setmand(p,'AuthorizeSettlement','N','auth','rep-new',1);counter(p,pending_consent_count=65536,revision_count=4096,revision_consent_count=65536,head=20000)
        x=a.change(p,'AuthorizeSettlement','N','auth',None,2);b.consent(x,'rep-new',error='P0001');b.consent(a.order(p),'uni',error='P0001');expect(p,65536,0)
        e=b.consent(x,'auth',suffix='-first');expect(p,65537,1);e2=b.consent(x,'auth',suffix='-replacement');expect(p,65537,1);b.rejected(x,[e],reason='consent_binding');b.apply(x,[e2]);expect(p,65536,0);require(a.mandates(p)[0]['representativeId'] is None,'revocación efectiva');require(usage(p)['revisions']==4096,'no consume cota de revisión')
        x=b.command(p,'BeginClosing',a.head(p),3);b.consent(x,'auth',error='P0001');ec=b.consent(x,'promoter',suffix='-close');expect(p,65537,1);b.apply(x,[ec]);expect(p,65536,0);b.apply(b.command(p,'RetireCommitment',a.head(p),3,commitmentId='C'));b.apply(b.command(p,'FinishClosing',a.head(p),3));require(b.obs(p)['capital']['returned']=='10','cierre y devolución')
        print('PASS 12A SQL 4 saturación inyectada, reemplazo protegido, revocación y cierre',flush=True)
        p='SATAGREEMENT';g.setup(p);pol=ag.policy(p);parties=pol.get('requiredParties') or [x['partyId'] for x in pol['grants']];b.execute(ag.mandate(p,[ag.LIMITS],parties=parties),parties);counter(p,pending_consent_count=65536,revision_count=4096,revision_consent_count=65536)
        x=ag.revoke(p,'uni',2);b.consent(x,'partner',error='P0001');e=b.consent(x,'uni',suffix='-cancel');expect(p,65537,1);cancel(p,e,'uni',b.ACTORS['uni']);expect(p,65536,0);e=b.consent(x,'uni',suffix='-apply');b.apply(x,[e]);expect(p,65536,0);require(usage(p)['revisions']==4096 and usage(p)['revisionConsumed']==65536,'revocación de acuerdo sin cota económica')
        # Una plaza protegida expirada libera su contador sin reutilizar la evidencia.
        p='EXPIRESLOT';g.setup(p);a.setmand(p,'AuthorizeSettlement','N','auth','rep-new',1);x=a.change(p,'AuthorizeSettlement','N','auth',None,2);e=b.consent(x,'auth',end='3');expect(p,1,1);sql("UPDATE gf_fin.project SET last_at=3 WHERE project_id='EXPIRESLOT';");r=call('expire_consents',dict(workspaceId='W',projectId=p,executorId='executor'),'fin_w');require(r['expired']==1,'expiración protegida');expect(p,0,0)
        print('PASS 12A SQL 5 revocación de acuerdo y ciclo de plazas protegidas',flush=True)
        points=trajectory('DIFFERENTIAL');print('CHECKPOINTS '+json.dumps(points,separators=(',',':')),flush=True)
        print('PASS 12A SQL 6 trayectoria diferencial con oráculo independiente, grupo, mandato, compromiso y retorno',flush=True)
    print('PASS 12A SQL 6/6 grupos conformidad candidata; no aceptación de producción',flush=True)
if __name__=='__main__':main()
