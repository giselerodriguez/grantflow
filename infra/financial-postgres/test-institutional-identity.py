#!/usr/bin/env python3
"""CORE-12B.1: directorio financiero, procedencia y revocaciones reales.
Reutiliza el fixture de 016; no ejecuta sus tests ni campañas anteriores.
"""
import concurrent.futures
import copy
import importlib.util
from pathlib import Path
import re
import select
import subprocess
import sys
import time

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('guard', Path(__file__).with_name('test-institutional-evidence-guard.py'))
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)
f,b,cap,sql,require = g.f,g.b,g.cap,g.sql,g.require
ROOT=g.ROOT
ADMIN='b1_identity_admin'


def admin(fn,*args,error=None):
    values=','.join('true' if x is True else 'false' if x is False else b.literal(x) for x in args)
    return sql('SELECT gf_fin.admin_'+fn+'('+values+');',ADMIN,error)


def principal(s,active=True):
    return admin('set_principal',g.principal(s),active)


def member(s,o='U1',active=True):
    return admin('set_membership',g.principal(s),o,active)


def issue(s,capability,actor,w='W',o='U1',error=None):
    return admin('issue_grant',g.principal(s),o,w,capability,actor,error=error)


def count_grants(s):
    return int(sql('SELECT count(*) FROM gf_fin.scope_grant WHERE login_name='+b.literal(g.principal(s))+';'))


def read(s,w='W',error=None):
    return g.scoped(s,'SELECT gf_fin.read_capital('+b.literal(w)+','+b.literal(g.PROJECT)+');',w=w,role=g.READER,error=error)


def wait_blocked(app,future):
    for _ in range(60):
        if future.done(): break
        if sql('SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='+b.literal(app)+' AND cardinality(pg_blocking_pids(pid))>0)::text;')=='true': return
        time.sleep(.1)
    raise RuntimeError('no se observó lock: '+app)


def psql_cmd(role):
    return ['docker','exec','-i',cap.NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-U',role,'-d',cap.DB]


def hold_then_race(held_role,held_sql,worker_role,worker_sql,app):
    # Primera operación obtiene sus locks y espera COMMIT. La segunda debe
    # aparecer bloqueada en PostgreSQL antes de permitir el primer commit.
    held=subprocess.Popen(psql_cmd(held_role),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
    try:
        held.stdin.write(held_sql+"\nSELECT 'LOCKED';\n"); held.stdin.flush()
        require(bool(select.select([held.stdout],[],[],10)[0]) and held.stdout.readline().strip()=='LOCKED','primera operación no obtuvo lock')
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            future=pool.submit(cap.run,psql_cmd(worker_role),worker_sql,35)
            try: wait_blocked(app,future)
            finally:
                held.stdin.write('COMMIT;\n'); held.stdin.flush()
            result=future.result(timeout=40)
        held.stdin.close(); held.wait(timeout=10)
        require(held.returncode==0,'commit de primera operación: '+held.stderr.read()[:500])
        return result
    finally:
        if not held.stdin.closed: held.stdin.close()
        if held.poll() is None:
            try: held.wait(timeout=5)
            except subprocess.TimeoutExpired: held.kill();held.wait()
        held.stdout.close();held.stderr.close()


def main():
    with f.isolated():
        for path in sorted((ROOT/'infra/financial-postgres').glob('[0-9][0-9][0-9]_*.sql')):
            if 5<=int(path.name[:3])<=16: sql(path.read_text())
        sql(f'CREATE ROLE {g.WRITER} LOGIN; CREATE ROLE {g.READER} LOGIN; GRANT gf_fin_runtime_writer TO {g.WRITER}; GRANT gf_fin_runtime_reader TO {g.READER};')
        initial=[('cfg','Configure','promoter'),('valuer','Consent','val'),('executor','Execute','executor'),('executor','OwnReceipt','workspace'),('reader','Read','workspace')]
        for sub,c,a in initial: g.grant(sub,c,a)
        v=g.shift(copy.deepcopy(b.V),g.now()-1000)
        opening,config=v['opening'],v['config']
        opening['projectId']=config['projectId']=g.PROJECT
        require(g.runtime_call('cfg','open_capital_project_v2',opening)['status']=='Configured','apertura previa')
        require(g.runtime_call('cfg','configure_terms',config)['status']=='Configured','términos previos')
        p=g.valuation(2,0); g.register(p,'legacy-017')
        before=g.snapshot()
        logical='B1-IDENTITY-LOGICAL'; b.setup(logical); logical_before=b.obs(logical)
        sql((ROOT/'infra/financial-postgres/017_institutional_identity.sql').read_text())
        sql(f'CREATE ROLE {ADMIN} LOGIN; GRANT gf_fin_identity_admin TO {ADMIN};')
        require(sql('SELECT count(*) FROM gf_fin.institutional_legacy_grant;')==str(len(initial)),'cuarentena no preservó grants')
        require(sql('SELECT count(*) FROM gf_fin.scope_grant WHERE organization_id IS NOT NULL;')=='0','se promovieron grants sin autorización')
        require(b.obs(logical)==logical_before,'perfil Logical alterado')
        read('reader',error='42501'); g.apply(p,'legacy-017',error='42501')
        for o in ('U1','U2'): admin('add_organization',o)
        for w in ('W','W2'): admin('add_workspace',w)
        for w,o in [('W','U1'),('W','U2'),('W2','U2')]: admin('set_workspace_org',w,o,True)
        for s in ('cfg','valuer','executor','reader','other'):
            principal(s);member(s)
        read('reader',error='42501') # membresía sin grant
        for sub,c,a in initial: require(issue(sub,c,a).isdigit(),'alta efectiva')
        require(g.snapshot()==before,'migración o provisioning alteró economía')
        g.expect_revoked(p,'legacy-017')
        print('PASS 12B.1 SQL 1 cuarentena conservadora, membresía sin permiso, historia y Logical preservados',flush=True)

        # Un principal puede pertenecer a más de una organización, un workspace
        # puede recibir permisos de más de una organización, sin unión implícita.
        member('valuer','U2');issue('valuer','Read','workspace',o='U2');issue('valuer','Read','workspace',w='W2',o='U2')
        issue('valuer','Consent','val',o='U2',error='23505')
        issue('valuer','Read','workspace',w='W2',o='U1',error='42501')
        issue('valuer','OwnReceipt','val',o='U2',error='42501')
        g.register(p,'member-old'); before=g.snapshot()
        member('valuer',active=False);g.expect_revoked(p,'member-old');require(g.snapshot()==before,'baja membresía produjo efectos')
        require(count_grants('valuer')==2 and read('valuer') is not None and read('valuer','W2') is None,'baja afectó otra organización')
        issue('valuer','Consent','val',error='42501');member('valuer');require(count_grants('valuer')==2,'reingreso repuso grant')
        issue('valuer','Consent','val');g.expect_revoked(p,'member-old');require(g.snapshot()==before,'reingreso reactivó evidencia')
        g.register(p,'member-fresh');result=g.apply(p,'member-fresh');require(result['successor']=='1','nuevo consentimiento válido')
        print('PASS 12B.1 SQL 2 organizaciones y workspaces N:M, procedencia única, baja de membresía y no replay',flush=True)

        principal('executor',False);g.receipt('executor',p['requestId'],error='42501');g.apply(p,'member-fresh',error='42501')
        issue('executor','Execute','executor',error='42501');principal('executor');require(count_grants('executor')==0,'reactivación restauró permisos')
        g.receipt('executor',p['requestId'],error='42501');issue('executor','OwnReceipt','workspace');require(g.receipt('executor',p['requestId'])==result,'recibo histórico tras permiso nuevo')
        g.apply(p,'member-fresh',error='42501');issue('executor','Execute','executor')
        # La baja global del firmante elimina permisos en ambas organizaciones y workspaces.
        p2=g.valuation(3,1);g.register(p2,'global-old');before=g.snapshot();principal('valuer',False)
        require(count_grants('valuer')==0,'baja global incompleta');read('valuer',error='42501');g.expect_revoked(p2,'global-old')
        principal('valuer');issue('valuer','Consent','val');g.expect_revoked(p2,'global-old');require(g.snapshot()==before,'baja global reactivó evidencia')
        print('PASS 12B.1 SQL 3 baja global, recibo y replay con permiso vigente, no restauración implícita',flush=True)

        # Desvincular una organización del workspace no revoca los grants de
        # otra organización ni los de otros workspaces de la misma organización.
        issue('valuer','Read','workspace',o='U2');issue('valuer','Read','workspace',w='W2',o='U2')
        admin('set_workspace_org','W','U2',False);read('valuer',error='42501');require(read('valuer','W2') is None,'desvinculación afectó otro workspace')
        require(count_grants('valuer')==2,'desvinculación eliminó grants ajenos');issue('valuer','Read','workspace',o='U2',error='42501')
        admin('set_workspace_org','W','U2',True);read('valuer',error='42501');issue('valuer','Read','workspace',o='U2');require(read('valuer') is not None,'alta nueva')
        require(admin('revoke_grant',g.principal('valuer'),'W','Read','workspace')=='t','revocar grant puntual')
        read('valuer',error='42501')
        print('PASS 12B.1 SQL 4 desvinculación acotada y revocación puntual, sin herencia de permisos',flush=True)

        # Primero gana la revocación global, luego la mutación autorizada que
        # ya tomó el grant de ejecución pero aún no consumió el del firmante.
        g.register(p2,'race-denied');before=g.snapshot();app='gf-b1-global-revoke-first'
        held='BEGIN; DO $$ BEGIN PERFORM gf_fin.admin_set_principal('+b.literal(g.principal('valuer'))+',false); END $$;'
        worker=g.scoped_stmt('executor',g.transition_stmt(p2,'race-denied'),app=app)
        r=hold_then_race(ADMIN,held,g.WRITER,worker,app)
        require(r.returncode!=0 and re.search(r'ERROR:\s+P0001:\s+consent_revoked',r.stderr),'revocación no ganó: '+r.stderr[:500]);require(g.snapshot()==before,'revocación produjo efectos')
        principal('valuer');issue('valuer','Consent','val');g.expect_revoked(p2,'race-denied')
        # Luego gana la mutación: el administrador espera hasta su COMMIT.
        g.register(p2,'race-committed');app='gf-b1-global-execution-first'
        held='BEGIN; SET LOCAL gf.fin_principal='+b.literal(g.principal('executor'))+"; SET LOCAL gf.fin_workspace='W'; DO $$ BEGIN PERFORM gf_fin.apply_transition("+b.jsonarg(p2)+','+b.jsonarg(['race-committed'])+'); END $$;'
        worker='BEGIN; SET LOCAL application_name='+b.literal(app)+'; SELECT gf_fin.admin_set_principal('+b.literal(g.principal('valuer'))+',false); COMMIT;'
        r=hold_then_race(g.WRITER,held,ADMIN,worker,app)
        require(r.returncode==0,'revocación posterior: '+r.stderr[:500]);require(count_grants('valuer')==0,'baja posterior incompleta')
        require(g.snapshot()[0]['capital']['head']=='2','mutación previa no preservada');require(g.receipt('executor',p2['requestId'])['successor']=='2','recibo previo no preservado')
        # Una alta concurrente no puede adelantarse a la baja de su fuente.
        app='gf-b1-membership-provision'
        held='BEGIN; DO $$ BEGIN PERFORM gf_fin.admin_set_membership('+b.literal(g.principal('other'))+",'U1',false); END $$;"
        worker='BEGIN; SET LOCAL application_name='+b.literal(app)+'; SELECT gf_fin.admin_issue_grant('+b.literal(g.principal('other'))+",'U1','W','Read','workspace'); COMMIT;"
        r=hold_then_race(ADMIN,held,ADMIN,worker,app)
        require(r.returncode!=0 and re.search(r'ERROR:\s+42501:\s+inactive_membership',r.stderr),'alta tras baja de membresía: '+r.stderr[:500]);require(count_grants('other')==0,'alta sobrevivió baja')
        member('other','U2');app='gf-b1-link-provision'
        held="BEGIN; DO $$ BEGIN PERFORM gf_fin.admin_set_workspace_org('W','U2',false); END $$;"
        worker='BEGIN; SET LOCAL application_name='+b.literal(app)+'; SELECT gf_fin.admin_issue_grant('+b.literal(g.principal('other'))+",'U2','W','Read','workspace'); COMMIT;"
        r=hold_then_race(ADMIN,held,ADMIN,worker,app)
        require(r.returncode!=0 and re.search(r'ERROR:\s+42501:\s+inactive_workspace_org',r.stderr),'alta tras baja de vínculo: '+r.stderr[:500]);require(count_grants('other')==0,'alta sobrevivió desvinculación')
        print('PASS 12B.1 SQL 5 dos órdenes de carrera global y consumo; altas concurrentes con bajas de fuente',flush=True)

        for role in (g.WRITER,g.READER,ADMIN):
            for table in ('institutional_principal','institutional_membership','institutional_admin_event','institutional_legacy_grant','scope_grant'):
                sql('SELECT * FROM gf_fin.'+table+';',role,'42501')
        for role in (g.WRITER,g.READER,ADMIN):
            sql('UPDATE gf_fin.institutional_principal SET active=true;',role,'42501')
        for role in (g.WRITER,g.READER):
            sql('SELECT gf_fin.admin_set_principal('+b.literal(g.principal('valuer'))+',true);',role,'42501')
        sql('SELECT gf_fin.read_capital(\'W\',\'B1-SERVER\');',ADMIN,'42501')
        require(int(sql("SELECT count(*) FROM gf_fin.institutional_admin_event WHERE operation='RevokeGrant' AND detail->>'login_name'="+b.literal(g.principal('valuer'))+';'))>=4,'bajas sin trazabilidad')
        require(sql('SELECT count(*) FROM gf_fin.institutional_legacy_grant;')==str(len(initial)),'cuarentena alterada')
        print('PASS 12B.1 SQL 6 ACL de administración, auditoría de bajas y altas, sin acceso directo',flush=True)
    print('PASS 12B.1 SQL 6/6 grupos identidad financiera; no aceptación productiva',flush=True)


if __name__=='__main__': main()
