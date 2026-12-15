#!/usr/bin/env python3
"""10A: PostgreSQL real aislado, sin publicar puertos ni tocar gf_lab."""
import concurrent.futures
import json
from pathlib import Path
import re
import subprocess
import time
import uuid

ROOT=Path(__file__).resolve().parents[2]
IMAGE='postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9'
NAME='grantflow-fin10a-'+uuid.uuid4().hex
DB='grantflow_fin_test'
MAX=2**64-1

def require(ok,msg):
    if not ok: raise RuntimeError(msg)

def run(args, data=None, timeout=45):
    return subprocess.run(args,input=data,text=True,capture_output=True,timeout=timeout,cwd=ROOT)

def sql(text,role='gf_admin',error=None):
    r=run(['docker','exec','-i',NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-U',role,'-d',DB],text)
    if error:
        require(r.returncode!=0 and re.search(r'ERROR:\s+'+re.escape(error)+r':',r.stderr) is not None,
                'se esperaba SQLSTATE '+error+'; '+r.stderr.strip()[:1200])
        return None
    require(r.returncode==0,'SQL falló: '+r.stderr.strip()[:1500])
    return r.stdout.strip()

def literal(x): return "'"+x.replace("'","''")+"'"
def call(fn,p,role,error=None):
    v=sql('SELECT gf_fin.'+fn+'('+literal(json.dumps(p,separators=(',',':')))+'::jsonb);',role,error)
    return None if error else json.loads(v)
def read(w='W',p='P-DUAL',role='fin_r',error=None):
    v=sql(f'SELECT gf_fin.read_capital({literal(w)},{literal(p)});',role,error)
    return None if error or not v else json.loads(v)
def receipt(w,p,r,role='fin_w'):
    v=sql(f'SELECT gf_fin.read_receipt({literal(w)},{literal(p)},{literal(r)});',role)
    return json.loads(v) if v else None

def fixture():
    # Mismo corpus declarativo 09C. No ejecuta Reference ni obtiene esperados de SQL.
    r=run(['node','--input-type=module','-e',"import {dualGenesis,dualCheckpoints} from './off-chain/conformance/dual-vector.mjs'; console.log(JSON.stringify({g:dualGenesis(),rows:dualCheckpoints},(_,v)=>typeof v==='bigint'?String(v):v));"])
    require(r.returncode==0,'fixture 09C no disponible')
    return json.loads(r.stdout)

F=fixture();G=F['g'];A=G['agreements'][0]
def opening(w='W',p='P-DUAL'):
    return dict(workspaceId=w,projectId=p,openerId=G['openerId'],currencyId=G['denomination']['currencyId'],unitId=G['denomination']['unitId'],assetId=G['denomination']['assetId'],Q=G['denomination']['Q'],at=G['context']['at'],validFrom=G['project']['validFrom'],validUntil=G['project']['validUntil'],agreementId=A['agreementId'],funderId=A['funderId'],agreementEvidenceId=A['evidenceId'],agreementValidFrom=A['validFrom'],agreementValidUntil=A['validUntil'],totalLimit=A['totalLimit'])
def proof(e,amount=10,w='W',p='P-DUAL',i='C',source='source',ref=None,at=0,owner='refund'):
    return dict(workspaceId=w,projectId=p,evidenceId=e,sourceId=source,externalRef=ref or e,commitmentId=i,agreementId='A',funderId='uni',refundOwnerId=owner,assetId='lovelace',amount=str(amount),creditedAt=str(at),evidenceSha256='a'*64)
def command(e,head=0,version=0,amount=10,w='W',p='P-DUAL',i='C',at=0,owner='refund',request=None):
    return dict(workspaceId=w,projectId=p,requestId=request or 'req-'+e,operation='CommitFunds' if version==0 else 'ExpandFunds',expectedHead=str(head),at=str(at),commitmentId=i,agreementId='A',agreementVersion='1',agreementEvidenceId='AG1',commitmentVersion=str(version),funderId='uni',refundOwnerId=owner,amount=str(amount),validFrom='0',validUntil='30',evidenceId=e)
def apply(c,role='fin_w',error=None):return call('apply_income',c,role,error)
def accredit(p,role='fin_a',error=None):return call('accredit_income',p,role,error)
def prefix(n):
    s=read(); row=F['rows'][n]; c=s['commitments'][0] if s['commitments'] else None
    actual=[s[k] for k in ('capital','disbursed','returned','remaining','recognized')]+[c['version'] if c else '0',s['phase'],s['incomeCount']]
    expected=row[:5]+[row[10],row[11],row[13]]
    require(actual==expected,f'checkpoint {n} capital distinto: {actual} != {expected}')
    if c:require(c['funderId']=='uni' and c['refundOwnerId']=='refund' and c['validUntil']=='30' and c['agreementId']=='A','identidad capital')
    require(s['head']==str(n),'head distinto')

def counts(w='W',p='P-DUAL'):
    q=f'workspace_id={literal(w)} AND project_id={literal(p)}'
    return sql(f"SELECT (SELECT count(*) FROM gf_fin.income WHERE {q})||'|'||(SELECT count(*) FROM gf_fin.receipt WHERE {q})||'|'||(SELECT coalesce(sum(amount),0) FROM gf_fin.income WHERE {q});")

def main():
    started=False
    try:
        r=run(['docker','run','--rm','-d','--pull=never','--network','none','--name',NAME,'--tmpfs','/var/lib/postgresql/data','-e','POSTGRES_USER=gf_admin','-e','POSTGRES_DB='+DB,'-e','POSTGRES_HOST_AUTH_METHOD=trust',IMAGE])
        require(r.returncode==0,'no inició contenedor aislado: '+r.stderr.strip()[:1000]);started=True
        for _ in range(60):
            r=run(['docker','exec',NAME,'pg_isready','-h','127.0.0.1','-U','gf_admin','-d',DB],timeout=5)
            if r.returncode==0:break
            time.sleep(1)
        else:raise RuntimeError('PostgreSQL no listo')
        print('PG_VERSION='+sql('SHOW server_version;'),flush=True)
        sql((ROOT/'infra/financial-postgres/001_capital.sql').read_text())
        sql('''CREATE ROLE fin_c LOGIN; CREATE ROLE fin_a LOGIN; CREATE ROLE fin_w LOGIN; CREATE ROLE fin_r LOGIN; CREATE ROLE fin_other LOGIN; CREATE ROLE fin_both LOGIN;
GRANT gf_fin_config TO fin_c; GRANT gf_fin_attestor TO fin_a; GRANT gf_fin_writer TO fin_w,fin_other,fin_both; GRANT gf_fin_reader TO fin_r; GRANT gf_fin_attestor TO fin_both;
INSERT INTO gf_fin.scope_grant VALUES
('W','fin_c','Configure','promoter'),('W','fin_a','Accredit','source'),('W','fin_w','Write','uni'),('W','fin_r','Read','workspace'),('W','fin_both','Accredit','source'),('W','fin_both','Write','uni'),
('W2','fin_c','Configure','promoter'),('W2','fin_a','Accredit','source'),('W2','fin_other','Write','uni'),('W2','fin_r','Read','workspace');''')
        call('open_capital_project',opening(),'fin_w','42501')
        call('open_capital_project',{**opening(),'workspaceId':'W3'},'fin_c','42501')
        require(call('open_capital_project',opening(),'fin_c')['head']=='0','apertura')
        prefix(0)
        sql('SELECT * FROM gf_fin.commitment;','fin_r','42501')
        sql('INSERT INTO gf_fin.scope_grant VALUES(\'W\',\'fin_w\',\'Configure\',\'promoter\');','fin_w','42501')
        read('W3',error='42501')
        print('PASS 10A SQL 1 apertura restringida, roles y checkpoint de capital cero',flush=True)

        accredit(proof('I1'),role='fin_w',error='42501')
        accredit(proof('I1',source='untrusted'),error='42501')
        require(accredit(proof('I1'))['status']=='Accredited','acreditación')
        prefix(0)
        apply(command('unknown'),error='P0001')
        apply(command('I1',amount=11),error='P0001')
        apply(command('I1',owner='other'),error='P0001')
        accredit(proof('duplicate',ref='I1'),error='23505')
        accredit(proof('self'),role='fin_both')
        apply(command('self'),role='fin_both',error='P0001')
        require(counts()=='0|0|0','acreditación creó capital')
        print('PASS 10A SQL 2 acreditación separada, identidad de ingreso y ausencia de capital por promesa',flush=True)

        c1=command('I1');r1=apply(c1);require(r1['status']=='Accounted' and r1['institutionalAccounting'] is True and r1['externalTransfer'] is False,'resultado contable')
        prefix(1)
        require(receipt('W','P-DUAL',c1['requestId'])==r1,'acuse nueva conexión')
        accredit(proof('I2',at=1));c2=command('I2',head=1,version=1,at=1);r2=apply(c2);prefix(2)
        require(r2['predecessor']=='1' and r2['successor']=='2' and r2['commitmentVersion']=='2','orden causal')
        require(apply(c1)==r1,'idempotencia antes de CAS')
        apply({**c1,'amount':'11'},error='P0001')
        require(counts()=='2|2|20','procedencia o acuses duplicados')
        observed=json.loads(sql("SELECT gf_fin.read_income('W','P-DUAL','I2');",'fin_r'))
        require(observed['amount']==observed['attestedAmount']=='10' and observed['funderId']=='uni' and observed['refundOwnerId']=='refund' and observed['predecessor']=='1' and observed['successor']=='2' and observed['accreditedBy']=='fin_a','evidencia de ingreso')
        require(not sql("SELECT gf_fin.read_income('W','P-DUAL','self');",'fin_r'),'ingreso sin aplicar visible como aplicado')
        require(sql("SELECT string_agg(evidence_id||':'||amount||':'||commitment_version,',' ORDER BY successor) FROM gf_fin.income WHERE workspace_id='W' AND project_id='P-DUAL';")=='I1:10:1,I2:10:2','historial')
        print('PASS 10A SQL 3 P-DUAL-09C capital 0/10/20, ingresos y acuse idempotente',flush=True)

        accredit(proof('I3',at=2));base=command('I3',head=2,version=2,at=2);before=read()
        for bad in [dict(base,expectedHead='1'),dict(base,commitmentVersion='1'),dict(base,agreementVersion='2'),dict(base,agreementEvidenceId='fake'),dict(base,refundOwnerId='other'),dict(base,validUntil='31'),dict(base,at='30'),dict(base,at='0'),dict(base,amount='11'),dict(base,amount='010'),dict(base,amount=10),dict(base,evidenceId='I2'),dict(base,operation='CommitFunds')]:
            apply(bad,error='P0001')
        accredit(proof('future',at=3));apply(dict(base,evidenceId='future'),error='P0001')
        apply(base,role='fin_other',error='42501')
        sql("UPDATE gf_fin.commitment SET capital=21 WHERE workspace_id='W';",'fin_w','42501')
        require(read()==before and counts()=='2|2|20','rechazo modificó estado')
        print('PASS 10A SQL 4 adversariales de vigencia, versiones, titular, replay y atomicidad',flush=True)

        call('open_capital_project',opening('W2','P-DUAL'),'fin_c')
        accredit(proof('dup-other',w='W2',ref='I1'),error='23505')
        accredit(proof('MAX',MAX,w='W2'));apply(command('MAX',amount=MAX,w='W2'),role='fin_other')
        accredit(proof('PLUS',1,w='W2'));before2=read('W2')
        apply(command('PLUS',head=1,version=1,amount=1,w='W2'),role='fin_other',error='23514')
        require(read('W2')==before2 and counts('W2')==f'1|1|{MAX}','overflow no atómico')
        require(receipt('W','P-DUAL',c1['requestId'],'fin_other') is None,'acuse ajeno')
        require(read()==before,'contaminación entre ámbitos')
        print('PASS 10A SQL 5 uint64 exacto, overflow y aislamiento de ámbitos',flush=True)

        # Dos sesiones concurrentes; no es prueba forzada de interleaving ni carga sostenida.
        call('open_capital_project',opening('W','race'),'fin_c');accredit(proof('race1',p='race'))
        c=command('race1',p='race')
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(apply,[c,c]))
        require(results[0]==results[1] and counts('W','race')=='1|1|10','duplicación concurrente')
        for e in ('race2','race3'):accredit(proof(e,p='race',at=1))
        def contender(e):
            c=command(e,head=1,version=1,p='race',at=1)
            r=run(['docker','exec','-i',NAME,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-U','fin_w','-d',DB],f'SELECT gf_fin.apply_income({literal(json.dumps(c))}::jsonb);')
            if r.returncode==0:return 'ok'
            require(re.search(r'ERROR:\s+P0001: head_window_or_limit',r.stderr) is not None,'conflicto inesperado: '+r.stderr[:1000]);return 'stale'
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(contender,['race2','race3']))
        require(sorted(results)==['ok','stale'] and counts('W','race')=='2|2|20','CAS concurrente')
        accredit(proof('race4',amount=7,p='race',i='C2',at=2));apply(command('race4',head=2,amount=7,p='race',i='C2',at=2))
        multiple=read('W','race');require(multiple['commitmentCount']==2 and multiple['capital']=='27' and counts('W','race')=='3|3|27','relación 1:N')
        sql("DELETE FROM gf_fin.scope_grant WHERE workspace_id='W' AND login_name='fin_w' AND capability='Write';")
        require(receipt('W','P-DUAL',c1['requestId'])==r1,'recuperación del acuse tras revocación')
        apply(base,error='42501')
        print('PASS 10A SQL 6 dos sesiones, acuse único y CAS de proyecto',flush=True)
        print('PASS 10A SQL 6/6 grupos; prefijo de capital 3/3',flush=True)
    finally:
        if started:
            # --rm elimina el contenedor y tmpfs; no se toca ningún volumen operativo.
            r=run(['docker','rm','-f',NAME]);require(r.returncode==0,'no se pudo eliminar contenedor de ensayo')
            print('PASS 10A contenedor aislado eliminado',flush=True)

if __name__=='__main__':main()
