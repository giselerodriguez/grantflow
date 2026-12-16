#!/usr/bin/env python3
"""CORE-12B.1: permisos vigentes de recibo y generaciones de consentimiento Server.
Servidor real descartable. No realiza I/O de red externa ni ejecuta suites históricas.
"""
import concurrent.futures
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import select
import subprocess
import sys
import time

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('final', Path(__file__).with_name('test-final.py'))
f = importlib.util.module_from_spec(spec)
spec.loader.exec_module(f)
b, cap, sql, require = f.b, f.cap, f.sql, f.require
ISSUER = 'https://identity.example.test'
WRITER = 'b1_shared_writer'
READER = 'b1_shared_reader'
PROJECT = 'B1-SERVER'


def principal(subject):
    return 'iss-v1:' + hashlib.sha256(json.dumps([ISSUER, subject], separators=(',', ':')).encode()).hexdigest()


def grant(subject, capability, actor, w='W'):
    sql('INSERT INTO gf_fin.scope_grant(workspace_id,login_name,capability,actor_id) VALUES (' + ','.join(map(b.literal, (w, principal(subject), capability, actor))) + ');')


def predicate(subject, capability, actor, w='W'):
    return ' AND '.join(k + '=' + b.literal(v) for k, v in zip(('workspace_id', 'login_name', 'capability', 'actor_id'), (w, principal(subject), capability, actor)))


def revoke(subject, capability, actor, w='W'):
    sql('DELETE FROM gf_fin.scope_grant WHERE ' + predicate(subject, capability, actor, w) + ';')


def scoped_stmt(subject, statement, w='W', app=None):
    return ('BEGIN;\nSET LOCAL gf.fin_principal = ' + b.literal(principal(subject)) + ';\nSET LOCAL gf.fin_workspace = ' + b.literal(w) + ';\n' + ('SET LOCAL application_name = ' + b.literal(app) + ';\n' if app else '') + statement + '\nCOMMIT;')


def scoped(subject, statement, w='W', role=WRITER, error=None):
    result = sql(scoped_stmt(subject, statement, w), role, error)
    return None if error or not result else json.loads(result)


def now():
    return int(sql('SELECT gf_fin.now_ms();'))


def runtime_call(subject, fn, p, error=None):
    return scoped(subject, 'SELECT gf_fin.' + fn + '(' + b.jsonarg(p) + ');', error=error)


def register(p, eid, error=None):
    return runtime_call('valuer', 'register_consent', dict(actorId='val', evidenceId=eid, validFrom=p['at'], validUntil=p['after']['validUntil'], command=p), error)


def transition_stmt(p, eid):
    return 'SELECT gf_fin.apply_transition(' + b.jsonarg(p) + ',' + b.jsonarg([eid]) + ');'


def apply(p, eid, error=None):
    return scoped('executor', transition_stmt(p, eid), error=error)


def expect_revoked(p, eid):
    cmd = ['docker', 'exec', '-i', cap.NAME, 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-U', WRITER, '-d', cap.DB]
    result = cap.run(cmd, scoped_stmt('executor', transition_stmt(p, eid)))
    require(result.returncode != 0 and re.search(r'ERROR:\s+P0001:\s+consent_revoked(?:\s|$)', result.stderr), 'se esperaba consent_revoked: ' + result.stderr[:500])


def receipt(subject, request, w='W', context='W', error=None):
    return scoped(subject, 'SELECT gf_fin.read_receipt(' + ','.join(map(b.literal, (w, PROJECT, request))) + ');', w=context, error=error)


def snapshot():
    return scoped('reader', "SELECT jsonb_build_object('capital',gf_fin.read_capital('W','B1-SERVER'),'terms',gf_fin.read_terms('W','B1-SERVER'));", role=READER), b.durable_counts(PROJECT)


def valuation(version, head):
    at = now()
    old = snapshot()[0]['terms']['needs'][0]['valuation']
    after = dict(old, version=str(version), evidenceId='valuation-' + str(version), validFrom=str(at), amount=str(100 - version))
    return b.command(PROJECT, 'ReviseValuation', head, at, targetId='N', after=after)


def shift(x, base):
    keys = {'at', 'validFrom', 'validUntil', 'agreementValidFrom', 'agreementValidUntil', 'exigibleFrom', 'dueAt'}
    if isinstance(x, list):
        return [shift(v, base) for v in x]
    if isinstance(x, dict):
        return {k: str(base + int(v) * 60000) if k in keys else shift(v, base) for k, v in x.items()}
    return x


def race(p, eid):
    # La revocación mantiene lock exclusivo sin confirmar. La operación real
    # debe esperar el grant; el orden se acredita observando el bloqueo, no sleep fijo.
    cmd = ['docker', 'exec', '-i', cap.NAME, 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', 'gf_admin', '-d', cap.DB]
    admin = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1)
    try:
        admin.stdin.write('BEGIN; DELETE FROM gf_fin.scope_grant WHERE ' + predicate('valuer', 'Consent', 'val') + "; SELECT 'LOCKED';\n")
        admin.stdin.flush()
        require(bool(select.select([admin.stdout], [], [], 10)[0]) and admin.stdout.readline().strip() == 'LOCKED', 'revocación no obtuvo lock')
        app = 'grantflow-b1-revocation-race'
        worker = ['docker', 'exec', '-i', cap.NAME, 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-U', WRITER, '-d', cap.DB]
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(cap.run, worker, scoped_stmt('executor', transition_stmt(p, eid), app=app), 30)
            blocked = False
            try:
                for _ in range(40):
                    if future.done(): break
                    blocked = sql("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='" + app + "' AND cardinality(pg_blocking_pids(pid))>0)::text;") == 'true'
                    if blocked: break
                    time.sleep(.1)
                require(blocked, 'no se observó lock de revocación')
            finally:
                admin.stdin.write('COMMIT;\n'); admin.stdin.flush()
            result = future.result(timeout=35)
            require(result.returncode != 0 and re.search(r'ERROR:\s+P0001:\s+consent_revoked', result.stderr), 'consumo no rechazado al confirmar revocación')
    finally:
        admin.stdin.close()
        try: admin.wait(timeout=5)
        except subprocess.TimeoutExpired: admin.kill(); admin.wait()
        admin.stdout.close(); admin.stderr.close()


def main():
    with f.isolated():
        for path in sorted((ROOT/'infra/financial-postgres').glob('[0-9][0-9][0-9]_*.sql')):
            if 5 <= int(path.name[:3]) <= 15: sql(path.read_text())
        sql(f'CREATE ROLE {WRITER} LOGIN; CREATE ROLE {READER} LOGIN; GRANT gf_fin_runtime_writer TO {WRITER}; GRANT gf_fin_runtime_reader TO {READER};')
        for sub, capname, actor in [('cfg','Configure','promoter'),('valuer','Consent','val'),('executor','Execute','executor'),('reader','Read','workspace'),('other','Execute','executor')]:
            grant(sub,capname,actor)
        base = now() - 1000
        v = shift(copy.deepcopy(b.V),base)
        opening, config = v['opening'], v['config']
        opening['projectId'] = config['projectId'] = PROJECT
        require(runtime_call('cfg','open_capital_project_v2',opening)['status']=='Configured','apertura Server v2')
        require(runtime_call('cfg','configure_terms',config)['status']=='Configured','términos Server')
        p = valuation(2,0)
        register(p,'legacy')
        logical='B1-LOGICAL'; b.setup(logical)
        lv=dict(b.obs(logical)['terms']['needs'][0]['valuation'],version='2',evidenceId='logical-v2',validFrom='1',amount='98')
        lc=b.command(logical,'ReviseValuation',0,1,targetId='N',after=lv); le=b.consent(lc,'val')
        logical_before=b.obs(logical)
        old = snapshot()
        sql((ROOT/'infra/financial-postgres/016_institutional_evidence_guard.sql').read_text())
        require(snapshot()==old and b.obs(logical)==logical_before,'migración alteró estado')
        require(b.apply(lc,[le])['successor']=='1','evidencia lógica histórica no preservada')
        require(sql("SELECT (institutional_grant_epoch IS NULL)::text FROM gf_fin.consent WHERE project_id='B1-SERVER' AND evidence_id='legacy';")=='true','migración inventó generación')
        expect_revoked(p,'legacy'); require(snapshot()==old,'consentimiento previo produjo efectos')
        require(runtime_call('valuer','cancel_consent',dict(workspaceId='W',projectId=PROJECT,actorId='val',evidenceId='legacy'))['status'] in ('Cancelled','AlreadyRetired'),'cancelar previo')
        # La reserva permanente de identidad usa la PK de version_evidence.
        retired_before = snapshot()
        register(p,'legacy',error='23505')
        require(snapshot()==retired_before,'reutilización de identidad produjo efectos')
        print('PASS 12B.1 SQL 1 migración conservadora, pendiente previo no promovido e identidad no reutilizable',flush=True)
        register(p,'old-grant'); epoch=sql("SELECT institutional_grant_epoch FROM gf_fin.consent WHERE project_id='B1-SERVER' AND evidence_id='old-grant';")
        require(epoch.isdigit(),'generación capturada')
        before=snapshot(); revoke('valuer','Consent','val'); expect_revoked(p,'old-grant'); grant('valuer','Consent','val')
        require(sql('SELECT grant_epoch FROM gf_fin.scope_grant WHERE '+predicate('valuer','Consent','val')+';')!=epoch,'generación reutilizada')
        expect_revoked(p,'old-grant'); require(snapshot()==before,'reotorgamiento reactivó evidencia')
        register(p,'before-update'); sql('UPDATE gf_fin.scope_grant SET actor_id=actor_id WHERE '+predicate('valuer','Consent','val')+';'); expect_revoked(p,'before-update'); require(snapshot()==before,'UPDATE reactivó evidencia')
        register(p,'fresh'); result=apply(p,'fresh'); require(result['successor']=='1','consentimiento nuevo')
        print('PASS 12B.1 SQL 2 revocación/reotorgamiento, evidencia anterior rechazada y nueva aplicada',flush=True)
        receipt('executor',p['requestId'],error='42501'); grant('executor','OwnReceipt','workspace'); grant('other','OwnReceipt','workspace')
        require(receipt('executor',p['requestId'])==result,'acuse propio');require(receipt('other',p['requestId']) is None,'acuse ajeno')
        receipt('executor',p['requestId'],w='W2',context='W2',error='42501');receipt('executor',p['requestId'],w='W2',error='42501')
        revoke('executor','Execute','executor');apply(p,'fresh',error='42501');require(receipt('executor',p['requestId'])==result,'consulta propia sin ejecutar')
        revoke('executor','OwnReceipt','workspace');receipt('executor',p['requestId'],error='42501');receipt('executor','inexistente',error='42501')
        grant('executor','Execute','executor')
        print('PASS 12B.1 SQL 3 recibo propio exige permiso vigente; separación de ejecución, ámbito y no enumeración',flush=True)
        p2=valuation(3,1); register(p2,'race'); before=snapshot();race(p2,'race');require(snapshot()==before,'carrera modificó estado');grant('valuer','Consent','val');expect_revoked(p2,'race');require(snapshot()==before,'replay tras carrera')
        print('PASS 12B.1 SQL 4 revocación concurrente observada, rechazo sin efectos y sin replay',flush=True)
        for role in (WRITER,READER):
            sql('SELECT * FROM gf_fin.scope_grant;',role,'42501');sql('SELECT * FROM gf_fin.consent;',role,'42501');sql("SELECT nextval('gf_fin.scope_grant_epoch');",role,'42501')
        require(sql("SELECT count(*) FROM gf_fin.receipt WHERE project_id='B1-SERVER';")=='1','recibo durable conservado')
        print('PASS 12B.1 SQL 5 generación y datos privados sin acceso directo; historia preservada',flush=True)
    print('PASS 12B.1 SQL 5/5 grupos frontera financiera inicial; no aceptación productiva',flush=True)


if __name__=='__main__': main()
