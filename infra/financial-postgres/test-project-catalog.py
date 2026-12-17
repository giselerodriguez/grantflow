#!/usr/bin/env python3
"""024 + HTTP/OIDC/pg sobre entorno aislado; no conecta a producción."""
import argparse
import copy
import importlib.util
import json
from pathlib import Path
import re
import secrets
import sys
import subprocess
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('rls',Path(__file__).with_name('test-financial-rls.py'))
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
i,g,f,b,cap,sql,require,ROOT=r.i,r.g,r.f,r.b,r.cap,r.sql,r.require,r.ROOT
MIG=ROOT/'infra/financial-postgres'
def catalog(s,w='W',after=None,context=None,error=None):
    return g.scoped(s,'SELECT gf_fin.read_project_catalog('+b.literal(w)+','+('NULL' if after is None else b.literal(after))+');',w=context or w,role=g.READER,error=error)
def main():
    parser=argparse.ArgumentParser();mode=parser.add_mutually_exclusive_group();mode.add_argument('--demo',action='store_true');mode.add_argument('--terms',action='store_true');mode.add_argument('--capital',action='store_true');mode.add_argument('--directory',action='store_true');args=parser.parse_args()
    require((ROOT/'off-chain/frontend-vue/build/financial/index.html').is_file(),'compilar frontend financiero primero')
    with f.isolated(runtime=True):
        for n in range(5,24):sql(next(MIG.glob(f'{n:03d}_*.sql')).read_text())
        r.setup_server();i.issue('cfg','Read','workspace');i.issue('cfg','OwnReceipt','workspace')
        logical=copy.deepcopy(b.V['opening']);logical['projectId']='CAT-LOGICAL';b.call('open_capital_project_v2',logical,'fin_c');before=g.snapshot();sql((MIG/'024_project_catalog.sql').read_text());require(g.snapshot()==before,'migración cambió estado económico')
        if args.demo or args.directory:
            sql((MIG/'025_own_faculties_directory.sql').read_text());require(g.snapshot()==before,'025 cambió estado económico')
        r.acl(g.READER,r.READER|{'read_session_epoch','read_project_catalog'});r.acl(g.WRITER,r.WRITER|{'read_session_epoch','lock_session_epoch','reconcile_mutation','execute_operational','reconcile_operational'});r.acl(i.ADMIN,r.ADMIN|({'admin_read_directory'} if args.demo or args.directory else set()))
        require(sql("SELECT count(*) FROM pg_class WHERE relnamespace='gf_fin'::regnamespace AND relrowsecurity AND relforcerowsecurity;")=='33','inventario RLS')
        if not args.demo and not args.terms and not args.capital and not args.directory:
            for role in (g.WRITER,i.ADMIN):sql("SELECT gf_fin.read_project_catalog('W',NULL);",role,'42501')
            sql("SELECT gf_fin.read_project_catalog('W',NULL);",g.READER,'42501')
            catalog('outsider',error='42501');catalog('cfg','W2',error='42501');catalog('reader','W',context='W2',error='42501')
            # Crear 51 aperturas por el puerto acreditado, no INSERT directo a proyectos.
            v=g.shift(copy.deepcopy(b.V),g.now()-1000)['opening'];v['workspaceId']='W'
            q="SELECT count(*) FROM (SELECT gf_fin.open_capital_project_v2("+b.jsonarg(v)+"||jsonb_build_object('projectId','CAT-'||lpad(n::text,3,'0'))) FROM generate_series(1,51) n) z;"
            require(g.scoped('cfg',q)==51,'fixture de catálogo')
            a=catalog('cfg');ids=[x['projectId'] for x in a['items']];require(len(ids)==50 and a['next']==ids[-1] and a['ownReceipt'] and a['configureActors']==[{'actorId':'promoter','organizationId':'U1'}],'página 1 y facultades propias')
            c=catalog('cfg',after=a['next']);ids+=[x['projectId'] for x in c['items']];require(len(c['items'])==2 and c['next'] is None and ids==sorted(set(ids)) and len(ids)==52,'página 2 y keyset')
            d=catalog('reader','W2');require([x['projectId'] for x in d['items']]==[g.PROJECT] and d['configureActors']==[] and not d['ownReceipt'],'scope y facultades')
            require('CAT-LOGICAL' not in ids,'proyecto lógico visible en perfil financiero')
            for n in range(50):i.issue('cfg','Configure','extra-'+str(n).zfill(2))
            overflow=catalog('cfg');require(overflow['configureOverflow'] and overflow['configureActors']==[],'facultades truncadas se presentan como completas')
            i.admin('revoke_grant',g.principal('cfg'),'W','Read','workspace');catalog('cfg',error='42501')
            print('PASS 024 catálogo: ACL/RLS, 50+2, scope, facultades propias, revocación y estado preservado',flush=True)
        if args.directory:
            for role in (g.READER,g.WRITER):sql("SELECT gf_fin.admin_read_directory('organizations',NULL,NULL,NULL,NULL);",role,'42501')
            own=catalog('cfg');require({g['capability'] for g in own['ownFaculties']}=={'Read','OwnReceipt','Configure'} and not own['facultiesOverflow'],'facultades propias')
            require(catalog('reader','W2')['ownFaculties']==[{'capability':'Read','actorId':'workspace','organizationId':'U1'}],'facultades de otro ámbito')
            catalog('cfg','W2',error='42501');catalog('outsider',error='42501')
            sql("SELECT gf_fin.admin_issue_grant("+b.literal(g.principal('cfg'))+",'U1','W','Write',('directory-'||lpad(n::text,3,'0'))::gf_fin.ident) FROM generate_series(0,254) n;",i.ADMIN)
            excess=catalog('cfg');require(excess['facultiesOverflow'] and excess['ownFaculties']==[],'overflow no parcial')
            sql("SELECT gf_fin.admin_revoke_grant("+b.literal(g.principal('cfg'))+",'W','Write',('directory-'||lpad(n::text,3,'0'))::gf_fin.ident) FROM generate_series(0,254) n;",i.ADMIN)
            require(not catalog('cfg')['facultiesOverflow'],'recuperación overflow')
            sql("SELECT gf_fin.admin_add_organization(('ORG-'||lpad(n::text,3,'0'))::gf_fin.ident) FROM generate_series(0,50) n;",i.ADMIN)
            print('PASS 025 directorio: ACL, RLS, facultades propias, scope y overflow cerrado',flush=True)
        if args.demo or args.capital:
            at=g.now();opening=dict(workspaceId='W',projectId='CONFIG-ENSAYO',openerId='promoter',currencyId='ARS',unitId='ARS-centavo',assetId='ARS-centavo',Q='10',at=str(at),validFrom=str(at),validUntil=str(at+86400000),agreementId='A',funderId='F',agreementEvidenceId='AG-A',agreementValidFrom=str(at),agreementValidUntil=str(at+43200000),totalLimit='10000000')
            require(r.scoped_call('cfg','open_capital_project_v2',opening)['status']=='Configured','demo configuración')
        passwords={k:secrets.token_hex(32) for k in ('reader','writer','admin')};roles={'reader':g.READER,'writer':g.WRITER,'admin':i.ADMIN}
        for k,role in roles.items():sql('ALTER ROLE '+role+' PASSWORD '+b.literal(passwords[k])+';')
        port=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(port.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',port.stdout.strip()) is not None,'puerto no loopback')
        data=json.dumps(dict(port=int(port.stdout.strip().split(':')[-1]),database=cap.DB,passwords=passwords,demo=args.demo,terms=args.terms,capital=args.capital,directory=args.directory,**roles))
        if args.demo:
            try:
                subprocess.run(['node','--experimental-strip-types','off-chain/persistence-postgres/tests/gf12c1-financial-catalog-runtime.mjs'],input=data,text=True,cwd=ROOT,check=True)
            except KeyboardInterrupt:
                pass
            return
        proc=cap.run(['node','--experimental-strip-types','off-chain/persistence-postgres/tests/gf12c1-financial-catalog-runtime.mjs'],data,timeout=120)
        print(proc.stdout,end='',flush=True);err=proc.stderr
        for value in passwords.values():err=err.replace(value,'[REDACTED]')
        require(proc.returncode==0,'integración catálogo HTTP/pg: '+err[:1000])
    print('PASS 12C.1 directorio y operador; no aceptación productiva' if args.directory else 'PASS 12C.1 capital y compromisos; no aceptación productiva' if args.capital else 'PASS 12C.1 configuración inicial; no aceptación productiva' if args.terms else 'PASS 12C.1 recorrido de constitución/lectura/recuperación; no aceptación productiva',flush=True)
if __name__=='__main__':main()
