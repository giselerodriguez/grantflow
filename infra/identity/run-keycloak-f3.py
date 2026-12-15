#!/usr/bin/env python3
"""Campaña aislada OIDC real + PostgreSQL de laboratorio. Sin credenciales reales."""
import json,os,secrets,socket,subprocess,sys,tempfile,time,urllib.request,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
IMAGE='quay.io/keycloak/keycloak:26.5.7'
def run(*args,timeout=30):
    p=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout,check=False)
    if p.returncode:raise RuntimeError('docker '+args[1]+' failed')
    return p.stdout.decode().strip()
def port():
    with socket.socket() as s:s.bind(('127.0.0.1',0));return s.getsockname()[1]
def private(path,obj,mode=0o600):
    with path.open('x') as f:json.dump(obj,f);f.write('\n')
    path.chmod(mode)
def main(phase):
    if not os.environ.get('GF_POSTGRES_READER_PASSWORD_FILE') or not os.environ.get('GF_POSTGRES_WRITER_PASSWORD_FILE'):raise RuntimeError('exportar rutas de credenciales PostgreSQL de laboratorio')
    if not os.environ.get('GF_F3_PLAYWRIGHT_MODULE') or not Path(os.environ['GF_F3_PLAYWRIGHT_MODULE']).is_file():raise RuntimeError('configurar GF_F3_PLAYWRIGHT_MODULE con index.mjs de Playwright local')
    module=Path(os.environ['GF_F3_PLAYWRIGHT_MODULE']).resolve()
    if module.name!='index.mjs' or json.loads((module.parent/'package.json').read_text())['version']!='1.65.2':raise RuntimeError('Playwright 1.65.2 requerido')
    if phase=='load' and not os.environ.get('GF_F3_RAW'):raise RuntimeError('faltan ruta de muestras')
    # No pull implícito. Ejecutar el ID inmutable de la imagen local comprobada.
    image=run('docker','image','inspect',IMAGE,'--format','{{.Id}}')
    if image!='sha256:45ae20191531eb608ddb0b775d012b40d3e4f942697f3214694887dd7c108d13':raise RuntimeError('imagen OIDC distinta de F1/F2')
    print('F3_PLAYWRIGHT=1.65.2',flush=True)
    print('F3_KEYCLOAK_IMAGE='+IMAGE+' '+image,flush=True)
    name='grantflow-f3-oidc-'+uuid.uuid4().hex;cid=None;label='grantflow.f3.oidc='+name
    provider_port,app_port=port(),port()
    while app_port==provider_port:app_port=port()
    provider='http://127.0.0.1:'+str(provider_port);origin='http://127.0.0.1:'+str(app_port);realm='grantflow-f3';issuer=provider+'/realms/'+realm
    with tempfile.TemporaryDirectory(prefix='gf-f3-oidc-') as tmp:
        d=Path(tmp);client='grantflow-institutional';secret=secrets.token_hex(32)
        users=[{'username':'gf-f3-a','password':secrets.token_urlsafe(32)},{'username':'gf-f3-b','password':secrets.token_urlsafe(32)}]
        realm_json={'realm':realm,'enabled':True,'sslRequired':'none','registrationAllowed':False,'resetPasswordAllowed':False,'loginWithEmailAllowed':False,'accessTokenLifespan':900,'clients':[{'clientId':client,'enabled':True,'protocol':'openid-connect','publicClient':False,'clientAuthenticatorType':'client-secret','secret':secret,'standardFlowEnabled':True,'directAccessGrantsEnabled':False,'implicitFlowEnabled':False,'serviceAccountsEnabled':False,'redirectUris':[origin+'/auth/callback'],'webOrigins':[],'attributes':{'pkce.code.challenge.method':'S256','id.token.signed.response.alg':'RS256'}}],'users':[{'username':u['username'],'enabled':True,'emailVerified':True,'firstName':'Laboratorio','lastName':u['username'],'email':u['username']+'@example.invalid','credentials':[{'type':'password','value':u['password'],'temporary':False}]} for u in users]}
        realm_file=d/'realm.json';private(realm_file,realm_json,0o644) # directorio anfitrión 0700, montaje de sólo lectura dentro del contenedor.
        credentials=d/'fixture.json';private(credentials,{'issuer':issuer,'origin':origin,'clientId':client,'clientSecret':secret,'users':users})
        try:
            cid=run('docker','create','--name',name,'--label',label,'--memory','1536m','--cpus','2','-p',f'127.0.0.1:{provider_port}:8080','--mount',f'type=bind,source={realm_file},target=/opt/keycloak/data/import/realm.json,readonly',image,'start-dev','--import-realm','--hostname='+provider,timeout=45)
            run('docker','start',cid);print('F3_KEYCLOAK_CONTAINER='+name,flush=True)
            for _ in range(120):
                try:
                    with urllib.request.urlopen(issuer+'/.well-known/openid-configuration',timeout=2) as r:
                        if json.load(r)['issuer']==issuer:break
                except Exception:pass
                if run('docker','inspect','--format','{{.State.Running}}',cid)!='true':raise RuntimeError('Keycloak stopped before discovery')
                time.sleep(1)
            else:raise RuntimeError('Keycloak discovery timeout')
            env={**os.environ,'GF_F3_OIDC_FIXTURE_FILE':str(credentials),'GF_F3_PHASE':phase,'GF_POSTGRES_POOL_MAX':'8'}
            p=subprocess.run(['node','--test','--test-reporter=spec','tests/f3-institutional.test.mjs'],cwd=ROOT/'off-chain/institutional-http',env=env,timeout=600,check=False)
            if p.returncode:raise RuntimeError('Keycloak/PostgreSQL tests failed')
            print('PASS F3 integración real + PostgreSQL',flush=True)
        finally:
            if cid:
                actual=run('docker','inspect','--format','{{index .Config.Labels "grantflow.f3.oidc"}}',cid)
                if actual!=name:raise RuntimeError('contenedor ajeno: no se elimina')
                run('docker','rm','-f','-v',cid,timeout=40);print('PASS F3 contenedor OIDC descartado',flush=True)
if __name__=='__main__':
    try:
        if sys.argv[1:] not in (['browser'],['load']):raise RuntimeError('argumentos invalidos')
        main(sys.argv[1])
    except Exception as e:print('FAIL F3 '+str(e),file=sys.stderr);sys.exit(1)
