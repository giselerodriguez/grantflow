#!/usr/bin/env python3
"""014: continuidad de autoridades económicas; PostgreSQL real aislado."""
import concurrent.futures, copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('joint',Path(__file__).with_name('test-joint-obligations.py'))
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
s=g.s;m=g.m;f=g.f;b=g.b;cap=g.cap;sql=g.sql;call=g.call;require=g.require

def head(p):return int(b.obs(p)['terms']['head'])
def mandates(p):return json.loads(sql(f"SELECT gf_fin.read_authority_mandates('W',{b.literal(p)});",'fin_r'))
def change(p,faculty,target,holder,rep,at,until=100):
    old=next((a for a in mandates(p) if a['faculty']==faculty and a['targetId']==target),None);v=int(old['version'])+1 if old else 1
    return b.command(p,'RevokeAuthorityMandate' if rep is None else 'ReviseAuthorityMandate',head(p),at,targetId=target,after=dict(faculty=faculty,holderId=holder,representativeId=rep,version=str(v),evidenceId=f'm-{faculty}-{target}-{v}',validFrom=str(at),validUntil=str(until)))
def setmand(p,faculty,target,holder,rep,at,until=100):
    x=change(p,faculty,target,holder,rep,at,until);return b.execute(x,[holder])
def need_revision(p,kind,target,at):
    n=next(n for n in b.obs(p)['terms']['needs'] if n['needId']==target);x=copy.deepcopy(n['valuation' if kind=='Valuation' else 'authorization']);v=int(x['version'])+1;x.update(version=str(v),evidenceId=f'{kind}-{target}-{v}',validFrom=str(at))
    if kind=='Authorization':x.update(valuationVersion=n['valuation']['version'],valuationEvidenceId=n['valuation']['evidenceId'])
    return b.command(p,'Revise'+kind,head(p),at,targetId=target,after=x)
def rule_revision(p,at):
    z=b.obs(p)['terms'];r=copy.deepcopy(next(x for x in z['rules'] if x['ruleId']=='ceiling'));r.pop('amount');v=int(r['version'])+1;r.update(version=str(v),evidenceId=f'ceiling-{v}',validFrom=str(at));r['formula']['cap']='90';base=next(x for x in z['bases'] if x['baseId']==r['baseId'] and x['version']==r['baseVersion']);return b.command(p,'ReviseRule',head(p),at,targetId='ceiling',after=dict(rule=r,base=base))
def rate_revision(p,at):
    r=copy.deepcopy(b.obs(p)['terms']['rate']);r.pop('k');v=int(r['version'])+1;r.update(version=str(v),evidenceId=f'R{v}',validFrom=str(at));return b.command(p,'ReviseRate',head(p),at,targetId=r['rateId'],after=r)
def order(p,oid='O'):
    mp=s.manifest(p,['E','N'],5);return g.order(p,mp,head(p),oid)
def evidence(x,actors,suffix=''):return [b.consent(x,a,suffix) for a in actors]
def recorded_mandates(receipt):return [a for c in receipt['effects']['consents'] for a in c.get('authorityMandates',[])] if 'consents' in receipt['effects'] else []
def main():
    with f.isolated():
        for name in ('005_eligibility.sql','006_settlement_consent.sql','007_eligibility_status.sql','008_agreement_mandates.sql','009_consent_lifecycle.sql','010_partitionable.sql','011_initial_mandates.sql','012_shared_partition_commitment.sql','013_joint_obligations.sql'):s.install(name)
        p='OLDAUTHORITY';g.setup(p);x=order(p,'old');ids=evidence(x,['auth','uni']);before=b.obs(p);pl=f.planning(p)
        s.install('014_authority_continuity.sql');require(b.obs(p)==before and f.planning(p)==pl,'migración sin mandatos no cambia lectura');b.apply(x,ids);g.checkpoint(p,10,0,60)
        for role in ('fin_r','fin_w','c_auth','fin_c'):
            sql('SELECT * FROM gf_fin.authority_mandate;',role,'42501');sql("SELECT gf_fin.authority_mandates('W','OLDAUTHORITY');",role,'42501')
        sql("SELECT gf_fin.read_authority_mandates('W','OLDAUTHORITY');",'fin_w','42501')
        print('PASS 12A SQL 1 migración, historia y encapsulamiento de mandatos',flush=True)
        p='AUTHORITY';g.setup(p);x=change(p,'ReviseValuation','N','val','rep-uni',1);before=b.obs(p);ids=evidence(x,['val'])
        for field,value in [('holderId','rep-uni'),('faculty','Execute'),('version','2'),('validUntil','101'),('representativeId','val')]:
            bad=copy.deepcopy(x);bad['after'][field]=value;b.rejected(bad,ids)
        b.rejected(x,evidence(x,['rep-uni'],'-wrong'),reason='consent_binding');r=b.apply(x,ids);require(b.apply(x,ids)==r,'idempotencia');require(mandates(p)[0]['holderId']=='val','titular estable');require(b.obs(p)['capital']['remaining']==before['capital']['remaining'],'sin movimiento de capital')
        y=change(p,'ReviseValuation','N','val','rep-new',2);b.execute(y,['val']);require(mandates(p)[0]['representativeId']=='rep-new','sustitución sin saliente');x=need_revision(p,'Valuation','N',3);b.rejected(x,evidence(x,['rep-uni'],'-old'));b.execute(x,['rep-new']);x=need_revision(p,'Valuation','E',4);b.execute(x,['val'])
        # Renovar la autorización de ambas valoraciones; sólo N se delega.
        setmand(p,'ReviseAuthorization','N','auth','rep-new',5);x=need_revision(p,'Authorization','N',6);b.rejected(x,evidence(x,['auth'],'-direct'));b.execute(x,['rep-new']);b.execute(need_revision(p,'Authorization','E',7),['auth'])
        a=g.planning(p,['E','N']);require(a['consentActors']==['auth','uni'],'delegación de revisión no autoriza liquidación');setmand(p,'AuthorizeSettlement','N','auth','rep-new',8);a=g.planning(p,['E','N']);require(a['consentActors']==['auth','rep-new','uni'],'planificación respeta la necesidad directa');b.execute(order(p),['auth','rep-new','uni']);g.checkpoint(p,10,0,60)
        print('PASS 12A SQL 2 titular, sustitución, facultades separadas y alcance por necesidad',flush=True)
        p='RULEQUOTE';g.setup(p);setmand(p,'ReviseRule','ceiling','uni','rep-new',1);x=rule_revision(p,2);b.rejected(x,evidence(x,['rep-new'],'-missing'));b.rejected(x,evidence(x,['uni','partner'],'-old'));b.execute(x,['partner','rep-new']);require(next(r for r in b.obs(p)['terms']['rules'] if r['ruleId']=='ceiling')['authorityId']=='uni','titular de regla')
        setmand(p,'ReviseRate','R','quote-authority','rep-uni',3);x=rate_revision(p,4);b.rejected(x,evidence(x,['quote-authority'],'-old'));b.execute(x,['rep-uni']);require(b.obs(p)['terms']['rate']['authorityId']=='quote-authority','titular cotización')
        setmand(p,'ReviseRule','ceiling','uni','partner',5);x=rule_revision(p,6);b.rejected(x,evidence(x,['partner'],'-collision'),reason='authority_mandate_cotitular_collision')
        print('PASS 12A SQL 3 fórmula/base, cotización y preservación de cotitulares',flush=True)
        p='AUTHREVOKE';g.setup(p);setmand(p,'AuthorizeSettlement','N','auth','rep-new',1);x=order(p);old=evidence(x,['auth','rep-new','uni']);setmand(p,'ReviseValuation','N','val','rep-uni',2);setmand(p,'AuthorizeSettlement','N','auth',None,3);setmand(p,'AuthorizeSettlement','N','auth','rep-new',4);y=dict(x,expectedHead=str(head(p)));b.rejected(y,old,reason='consent_binding');fresh=evidence(y,['auth','rep-new','uni'],'-fresh');b.apply(y,fresh);g.checkpoint(p,10,0,60);require(mandates(p)[0]['version']=='3','versión del mandato')
        p='EXPIREAUTH';g.setup(p);setmand(p,'AuthorizeSettlement','N','auth','rep-new',1,10);x=order(p);b.consent(x,'auth',error='P0001');b.rejected(x,['fake','fake2'],reason='authority_mandate_window');setmand(p,'AuthorizeSettlement','N','auth',None,10);b.execute(order(p),['auth','uni']);g.checkpoint(p,10,0,60)
        p='UNRELATEDAUTH';g.setup(p);x=order(p);ids=evidence(x,['auth','uni']);setmand(p,'ReviseValuation','N','val','rep-new',1);b.apply(dict(x,expectedHead=str(head(p))),ids);g.checkpoint(p,10,0,60)
        print('PASS 12A SQL 4 revocación, expiración, reotorgamiento y consentimiento no relacionado',flush=True)
        p='PARTAUTH';g.setup(p,17,3);setmand(p,'AuthorizeSettlement','N02','auth','rep-new',1);mp=s.manifest(p,['N00','N01','N02'],1,[0,0,1]);q0,q1=s.selections(mp,head(p));old=['old-rep','old-uni'];m.register(q1,'rep-new',old[0]);m.register(q1,'uni',old[1]);ids0=m.evidence(q0,'joint');setmand(p,'AuthorizeSettlement','N02','auth','rep-uni',2);m.reject(s.with_head(q1,head(p)),old);m.apply(s.with_head(q0,head(p)),ids0);q1=s.with_head(q1,head(p));m.register(q1,'rep-uni','fresh-rep');m.register(q1,'uni','fresh-uni');m.apply(q1,['fresh-rep','fresh-uni']);g.checkpoint(p,3,0,18);require(len(m.progress(mp)['applied'])==2,'conciliación')
        print('PASS 12A SQL 5 Partitionable, sustitución y compromiso compartido',flush=True)
        p='RACEAUTH';g.setup(p);setmand(p,'AuthorizeSettlement','N','auth','rep-new',1);x=order(p);ids=evidence(x,['auth','rep-new','uni']);y=change(p,'AuthorizeSettlement','N','auth',None,9);ids2=evidence(y,['auth']);jobs=[(x,ids),(y,ids2)]
        def attempt(job):
            cmd,ev=job;return cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','fin_w','-d',cap.DB],f'SELECT gf_fin.apply_transition({b.jsonarg(cmd)},{b.jsonarg(ev)});')
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:rs=list(pool.map(attempt,jobs))
        require(sum(r.returncode==0 for r in rs)==1,'un ganador');
        if rs[1].returncode==0:b.rejected(dict(x,expectedHead=str(head(p))),ids);g.checkpoint(p,0,10,0);b.apply(b.command(p,'RetireCommitment',head(p),30,commitmentId='C'));require(b.obs(p)['capital']['returned']=='10','recuperación')
        else:g.checkpoint(p,10,0,60);setmand(p,'AuthorizeSettlement','N','auth',None,11)
        print('PASS 12A SQL 6 carrera revocación/consumo y recuperación',flush=True)
        p='REVOKECAP';g.setup(p);setmand(p,'AuthorizeSettlement','N','auth','rep-new',1);sql("UPDATE gf_fin.project SET head=20000,revision_count=4096,revision_consent_count=65536 WHERE workspace_id='W' AND project_id='REVOKECAP';")
        setmand(p,'AuthorizeSettlement','N','auth',None,2);require(head(p)==20001 and mandates(p)[0]['representativeId'] is None,'revocación no bloqueada por cotas inyectadas');b.apply(b.command(p,'RetireCommitment',head(p),30,commitmentId='C'));require(b.obs(p)['capital']['returned']=='10','recuperación en frontera')
        p='LEGACYAUTH';b.setup(p);x=change(p,'ReviseValuation','N','val','rep-new',1);b.rejected(x,reason='authority_mandate_project')
        print('PASS 12A SQL 7 revocación en fronteras inyectadas y rechazo en perfil histórico',flush=True)
    print('PASS 12A SQL 7/7 grupos autoridades; no aceptación de producción',flush=True)
if __name__=='__main__':main()
