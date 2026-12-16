#!/usr/bin/env python3
"""Frontera 021 con instrumentación habilitada: integración dirigida, no campaña histórica."""
import importlib.util
import json
from pathlib import Path
import re
import secrets
import sys
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('operational',Path(__file__).with_name('test-operational-receipts.py'))
o=importlib.util.module_from_spec(spec);spec.loader.exec_module(o)
r,i,g,f,b,cap,sql,require,ROOT=o.r,o.i,o.g,o.f,o.b,o.cap,o.sql,o.require,o.ROOT

def main():
    with f.isolated(runtime=True):
        for n in range(5,22):sql(next((ROOT/'infra/financial-postgres').glob(f'{n:03d}_*.sql')).read_text())
        r.setup_server()
        passwords={k:secrets.token_hex(32) for k in ('reader','writer','admin')}
        for k,role in [('reader',g.READER),('writer',g.WRITER),('admin',i.ADMIN)]:sql('ALTER ROLE '+role+' PASSWORD '+b.literal(passwords[k])+';')
        port=cap.run(['docker','port',cap.NAME,'5432/tcp']);require(port.returncode==0 and re.fullmatch(r'127\.0\.0\.1:[0-9]+',port.stdout.strip()) is not None,'puerto no loopback')
        data=json.dumps(dict(port=int(port.stdout.strip().split(':')[-1]),database=cap.DB,passwords=passwords,reader=g.READER,writer=g.WRITER,admin=i.ADMIN))
        proc=cap.run(['node','off-chain/persistence-postgres/tests/gf12b2-telemetry-runtime.mjs'],data,timeout=120)
        # Nunca imprimir excepción/argumentos del driver ni credenciales.
        failure=re.search(r'FAIL integración telemetría; paso [1-6] (?:assertion|runtime)',proc.stderr)
        require(proc.returncode==0,'integración telemetría HTTP/pg falló; código '+str(proc.returncode)+(' '+failure.group(0) if failure else ''))
        require(proc.stdout.strip()=='PASS 12B.2 telemetría SQL 1 HTTP/OIDC/pg real, siete viajes, reconciliación y descarte medidos sin datos privados','salida inesperada del fixture')
        print(proc.stdout,end='',flush=True)
    print('PASS 12B.2 telemetría 1/1 grupo SQL/HTTP/pg; no benchmark ni aceptación productiva',flush=True)
if __name__=='__main__':main()
