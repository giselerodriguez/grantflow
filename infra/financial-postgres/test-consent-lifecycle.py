#!/usr/bin/env python3
"""CORE-12A: ciclo operativo y cotas de evidencia aplicada; PostgreSQL descartable."""
import concurrent.futures, copy, importlib.util, json, sys
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('mandates',Path(__file__).with_name('test-agreement-mandates.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
f=m.f;b=m.b;cap=m.cap;sql=m.sql;call=m.call;require=m.require

def usage(p):
    return json.loads(sql(f"SELECT gf_fin.read_consent_usage('W',{b.literal(p)});",'fin_r'))
def expect(p,pending,settled=0,revised=0,revisions=0,rates=0):
    require(usage(p)==dict(pending=pending,settlementConsumed=settled,revisionConsumed=revised,revisions=revisions,rateRevisions=rates),'contadores '+p+': '+str(usage(p)))
def cancel(p,e,actor='auth',role='c_auth',error=None):
    return call('cancel_consent',dict(workspaceId='W',projectId=p,actorId=actor,evidenceId=e),role,error)
def expire(p,role='fin_w',error=None):
    return call('expire_consents',dict(workspaceId='W',projectId=p,executorId='executor'),role,error)
def order(p,at=10,oid='O'):
    return m.s.order(p,at=at,order_id=oid)
def ledger(p):
    return sql(f"SELECT evidence_id||':'||coalesce(used_at::text,retired_reason,'Pending') FROM gf_fin.consent WHERE workspace_id='W' AND project_id={b.literal(p)} ORDER BY evidence_id;")
def rate(p,v,at):
    z=b.obs(p)['terms'];x=copy.deepcopy(v['config']['rate']);x.update(version=str(int(z['rate']['version'])+1),evidenceId='rate-new-'+str(at),validFrom=str(at));return b.command(p,'ReviseRate',int(z['head']),at,after=x,targetId=x['rateId'])
def fixture_counter(p,**kw):
    # Inyección administrativa deliberada de frontera; NO pretende acreditar 65k efectos reales.
    assert set(kw)<= {'pending_consent_count','settlement_consent_count','revision_consent_count','revision_count','rate_revision_count','consent_count'}
    sql('UPDATE gf_fin.project SET '+','.join(k+'='+str(int(v)) for k,v in kw.items())+f" WHERE workspace_id='W' AND project_id={b.literal(p)};")
def main():
    r=cap.run(['node','--input-type=module','-e',"import {postgresEligibilityVector} from './off-chain/conformance/eligibility-vector.mjs';console.log(JSON.stringify(postgresEligibilityVector(),(_,v)=>typeof v==='bigint'?String(v):v));"])
    require(r.returncode==0,'corpus '+r.stderr[:1000]);v=json.loads(r.stdout)
    with f.isolated():
        for migration in ('005_eligibility.sql','006_settlement_consent.sql','007_eligibility_status.sql','008_agreement_mandates.sql'):sql((ROOT/'infra/financial-postgres'/migration).read_text())
        p='MIGRATE';m.setup(p,v);x=order(p);b.execute(x,['auth','uni']);b.execute(m.maximum(p,11,True),m.OWNERS);y=order(p,12,'pending');es=m.evidence(y,['auth','uni']);before=b.obs(p);hist=b.trace(p,2);raw=sql("SELECT jsonb_agg(to_jsonb(c) ORDER BY evidence_id) FROM gf_fin.consent c WHERE project_id='MIGRATE';")
        sql((ROOT/'infra/financial-postgres/009_consent_lifecycle.sql').read_text());expect(p,2,2,2,1);require(b.obs(p)==before and b.trace(p,2)==hist,'migración alteró efectos');require(sql("SELECT jsonb_agg(to_jsonb(c)-ARRAY['retired_reason','retired_at'] ORDER BY evidence_id) FROM gf_fin.consent c WHERE project_id='MIGRATE';")==raw,'migración alteró evidencia')
        b.apply(y,es);expect(p,0,4,2,1)
        sql('SELECT * FROM gf_fin.consent;','fin_r','42501');sql("UPDATE gf_fin.consent SET retired_reason='Cancelled';",'fin_w','42501');sql("SELECT gf_fin.consent_class('Settle');",'fin_w','42501')
        print('PASS 12A SQL 1 migración y contadores aplicados sin reescribir evidencia',flush=True)
        p='CANCEL';m.setup(p,v);x=order(p);es=m.evidence(x,['auth','uni']);expect(p,2);before=b.obs(p);cancel(p,es[0],role='c_uni',error='42501');cancel(p,es[0],actor='uni',role='c_uni',error='42501')
        require(cancel(p,es[0])['status']=='Cancelled','cancelación propia');expect(p,1);require(cancel(p,es[0])['status']=='Cancelled','cancelación idempotente');expect(p,1);require(b.obs(p)==before,'cancelación alteró cabeza o capital')
        b.consent(x,'auth',error='23505');b.rejected(x,es,reason='consent_binding');expect(p,1);fresh=b.consent(x,'auth','-fresh');receipt=b.apply(x,[fresh,es[1]]);expect(p,0,2);require(b.apply(x,[fresh,es[1]])==receipt,'replay idempotente');expect(p,0,2);cancel(p,fresh,error='P0001');require('Cancelled' in ledger(p),'reserva histórica')
        print('PASS 12A SQL 2 cancelación propia, rechazo, replay y conservación',flush=True)
        p='EXPIRE';m.setup(p,v);x=order(p,1,'expired');es=[b.consent(x,a,end='2') for a in ['auth','uni']];future=order(p,10,'future');fresh=m.evidence(future,['auth','uni']);expect(p,4);require(expire(p)['expired']==0,'expiró antes de tiempo');expire(p,'outsider','42501');b.execute(m.maximum(p,2,True),m.OWNERS);expect(p,4,0,2,1);before=b.obs(p);require(expire(p)['expired']==2,'vigencia semiabierta');expect(p,2,0,2,1);require(expire(p)['expired']==0 and b.obs(p)==before,'limpieza no idempotente');require(cancel(p,es[0])['status']=='Expired','histórico expirado');b.consent(dict(x,expectedHead='2',at='2',validUntil='3'),'auth',end='3',error='23505');require(all(e in ledger(p) for e in fresh+es),'identidades no preservadas');require(sql("SELECT count(*) FROM gf_fin.version_evidence v JOIN gf_fin.consent c USING(workspace_id,project_id,evidence_id) WHERE c.project_id='EXPIRE';")=='6','registro permanente')
        p='BATCH';m.setup(p,v);x=order(p,1,'batch');payload=dict(actorId='auth',evidenceId='unused',validFrom='0',validUntil='2',command=x)
        require(sql(f"SELECT count(*) FROM (SELECT gf_fin.register_consent({b.jsonarg(payload)}||jsonb_build_object('evidenceId','batch-'||g)) FROM generate_series(1,257) g) z;",'c_auth')=='257','registro de lote');expect(p,257);b.execute(m.maximum(p,2,True),m.OWNERS);expect(p,257,0,2,1);require(expire(p)['expired']==256,'límite de lote');expect(p,1,0,2,1);require(expire(p)['expired']==1,'remanente de lote');expect(p,0,0,2,1)
        print('PASS 12A SQL 3 vencimiento por reloj lógico, autorización y reserva de identidad',flush=True)
        p='PENDING-CAP';m.setup(p,v);x=order(p);e=b.consent(x,'auth');fixture_counter(p,pending_consent_count=65535);b.consent(x,'uni');expect(p,65536);b.consent(x,'auth','-extra',error='P0001');cancel(p,e);expect(p,65535);b.consent(x,'auth','-replacement');expect(p,65536);require(b.obs(p)['capital']['disbursed']=='0','cupo operativo movió capital')
        p='SETTLE-CAP';m.setup(p,v);x=order(p);es=m.evidence(x,['auth','uni']);fixture_counter(p,settlement_consent_count=65535);before=usage(p);b.rejected(x,es,reason='settlement_evidence_capacity');require(usage(p)==before,'rechazo consumió cupo');fixture_counter(p,settlement_consent_count=65534);b.apply(x,es);expect(p,0,65536);b.execute(m.maximum(p,11,True),m.OWNERS);expect(p,0,65536,2,1)
        p='REVISION-CAP';m.setup(p,v);x=m.maximum(p,1,True);es=m.evidence(x,m.OWNERS);fixture_counter(p,revision_consent_count=65535);b.rejected(x,es,reason='revision_history_capacity');fixture_counter(p,revision_consent_count=65534,revision_count=4096);b.rejected(x,es,reason='revision_history_capacity');fixture_counter(p,revision_count=4095);b.apply(x,es);expect(p,0,0,65536,4096);b.execute(order(p,10),['auth','uni']);expect(p,0,2,65536,4096)
        print('PASS 12A SQL 4 fronteras de pendientes y consumos independientes (contadores inyectados)',flush=True)
        p='RATE-CAP';m.setup(p,v);x=rate(p,v,1);es=m.evidence(x,['quote-authority']);fixture_counter(p,rate_revision_count=4095);b.rejected(x,es,reason='rate_history_capacity');fixture_counter(p,rate_revision_count=4094);b.apply(x,es);expect(p,0,0,0,0,4095);fixture_counter(p,settlement_consent_count=65536,revision_consent_count=65536,revision_count=4096);head=int(b.obs(p)['terms']['head']);b.execute(b.command(p,'BeginClosing',head,2),['promoter']);expect(p,0,65536,65536,4096,4095);head=int(b.obs(p)['terms']['head']);b.apply(b.command(p,'RetireCommitment',head,2,commitmentId='C'));require(b.obs(p)['capital']['returned']=='20','cotas bloquean recuperación');b.apply(b.command(p,'FinishClosing',head+1,2));expect(p,0,65536,65536,4096,4095)
        print('PASS 12A SQL 5 cota de cotización independiente y recuperación sin veto',flush=True)
        p='RACE';m.setup(p,v);x=order(p);es=m.evidence(x,['auth','uni']);
        def attempt(stmt,role):
            return cap.run(['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U',role,'-d',cap.DB],stmt)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            a=pool.submit(attempt,f"SELECT gf_fin.cancel_consent({b.jsonarg(dict(workspaceId='W',projectId=p,actorId='auth',evidenceId=es[0]))});",'c_auth');d=pool.submit(attempt,f"SELECT gf_fin.apply_transition({b.jsonarg(x)},{b.jsonarg(es)});",'fin_w');a,d=a.result(),d.result()
        require((a.returncode==0)!=(d.returncode==0),'debe haber un único ganador');require('consent_binding' in d.stderr if a.returncode==0 else 'consent_consumed' in a.stderr,'motivo de rechazo en carrera');expect(p,1 if a.returncode==0 else 0,0 if a.returncode==0 else 2);require(b.obs(p)['capital']['disbursed']==('0' if a.returncode==0 else '5'),'carrera cancelación/consumo')
        p='LEGACY';b.setup(p);b.funds(p,'I1',amount=20);x=order(p);e=b.consent(x,'auth');cancel(p,e,error='P0001');expire(p,error='P0001');fixture_counter(p,consent_count=65536);b.consent(x,'uni',error='P0001');require(sql("SELECT consent_count FROM gf_fin.project WHERE project_id='LEGACY';")=='65536','perfil anterior alterado')
        print('PASS 12A SQL 6 carrera cancelación/consumo y perfil histórico',flush=True)
    print('PASS 12A SQL 6/6 grupos ciclo consentimiento; no aceptación de producción',flush=True)
if __name__=='__main__':main()
