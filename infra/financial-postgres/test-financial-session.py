#!/usr/bin/env python3
"""019: barrera de sesión real y recorrido HTTP/OIDC/pg real aislado."""
import importlib.util
import json
from pathlib import Path
import re
import secrets
import sys
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('rls',Path(__file__).with_name('test-financial-rls.py'))
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
i,g,f,b,cap,sql,require,ROOT=r.i,r.g,r.f,r.b,r.cap,r.sql,r.require,r.ROOT

def epoch(subject,role=g.READER,error=None):
    return sql(g.scoped_stmt(subject,'SELECT gf_fin.read_session_epoch();'),role,error)

def lock(subject,e,error=None):
    return sql(g.scoped_stmt(subject,'SELECT gf_fin.lock_session_epoch('+b.literal(e)+');'),g.WRITER,error)

def main():
    with f.isolated(runtime=True):
        for n in range(5,19):
            sql(next((ROOT/'infra/financial-postgres').glob(f'{n:03d}_*.sql')).read_text())
        r.setup_server();before=g.snapshot()
        sql((ROOT/'infra/financial-postgres/019_financial_session_fence.sql').read_text())
        require(g.snapshot()==before,'migración alteró estado financiero')
        e=epoch('executor');require(e.isdigit() and int(e)>0,'generación inicial')
        lock('executor',e)
        sql('SELECT gf_fin.read_session_epoch();',g.READER,'42501')
        sql(g.scoped_stmt('executor','SELECT gf_fin.lock_session_epoch('+b.literal(e)+');'),g.READER,'42501')
        sql('SELECT * FROM gf_fin.institutional_principal;',g.WRITER,'42501')
        sql('SELECT * FROM gf_fin.institutional_principal;',g.READER,'42501')
        sql("SELECT gf_fin.read_session_epoch();",i.ADMIN,'42501')
        require(sql("SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='gf_fin.institutional_principal'::regclass;")=='t','RLS principal')
        r.acl(g.READER,r.READER|{'read_session_epoch'});r.acl(g.WRITER,r.WRITER|{'read_session_epoch','lock_session_epoch'});r.acl(i.ADMIN,r.ADMIN)
        print('PASS 12B.1 sesión SQL 1 migración, generación propia, ACL y preservación',flush=True)
        i.principal('executor',False);epoch('executor',error='42501');lock('executor',e,error='42501')
        i.principal('executor',True);fresh=epoch('executor');require(fresh!=e,'generación reutilizada');lock('executor',e,error='42501');lock('executor',fresh)
        i.issue('executor','Execute','executor');i.issue('executor','OwnReceipt','workspace')
        print('PASS 12B.1 sesión SQL 2 baja/reactivación no revive generación; otorgamiento explícito',flush=True)
        # Revocation first: old generation blocked then rejected.
        app='gf-session-revoke-first'
        held='BEGIN; DO $$ BEGIN PERFORM gf_fin.admin_set_principal('+b.literal(g.principal('executor'))+',false); END $$;'
        worker=g.scoped_stmt('executor','SELECT gf_fin.lock_session_epoch('+b.literal(fresh)+');',app=app)
        result=i.hold_then_race(i.ADMIN,held,g.WRITER,worker,app)
        require(result.returncode!=0 and re.search(r'ERROR:\s+42501:',result.stderr),'baja primero: '+result.stderr[:400])
        i.principal('executor',True);new=epoch('executor');require(new!=fresh,'generación tras carrera');i.issue('executor','Execute','executor');i.issue('executor','OwnReceipt','workspace')
        # Mutation first: lock and real financial transition before allowing admin to finish.
        p=g.valuation(2,0);g.register(p,'session-fence-consent')
        held=g.scoped_stmt('executor','DO $$ BEGIN PERFORM gf_fin.lock_session_epoch('+b.literal(new)+'); PERFORM gf_fin.apply_transition('+b.jsonarg(p)+','+b.jsonarg(['session-fence-consent'])+'); END $$;').rsplit('COMMIT;',1)[0]
        app='gf-session-write-first';worker='BEGIN; SET LOCAL application_name='+b.literal(app)+'; DO $$ BEGIN PERFORM gf_fin.admin_set_principal('+b.literal(g.principal('executor'))+',false); END $$; COMMIT;'
        result=i.hold_then_race(g.WRITER,held,i.ADMIN,worker,app)
        require(result.returncode==0,'mutación primero: '+result.stderr[:400]);require(str(g.snapshot()[0]['capital']['head'])=='1','mutación histórica no preservada')
        lock('executor',new,error='42501')
        print('PASS 12B.1 sesión SQL 3 ambos órdenes de carrera baja/mutación con lock observado',flush=True)
        passwords={k:secrets.token_hex(32) for k in ('reader','writer','admin')}
        for k,role in [('reader',g.READER),('writer',g.WRITER),('admin',i.ADMIN)]:sql('ALTER ROLE '+role+' PASSWORD '+b.literal(passwords[k])+';')
        port=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(port.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',port.stdout.strip()) is not None,'puerto no loopback')
        data=json.dumps(dict(port=int(port.stdout.strip().split(':')[-1]),database=cap.DB,passwords=passwords,reader=g.READER,writer=g.WRITER,admin=i.ADMIN))
        proc=cap.run(['node','off-chain/persistence-postgres/tests/gf12b1-financial-session-runtime.mjs'],data,timeout=120)
        err=proc.stderr
        for secret in passwords.values():err=err.replace(secret,'[REDACTED]')
        print(proc.stdout,end='',flush=True);require(proc.returncode==0,'integración pg/HTTP: '+err[:1500])
    print('PASS 12B.1 sesión 4/4 grupos SQL/HTTP/pg; no aceptación productiva',flush=True)
if __name__=='__main__':main()
