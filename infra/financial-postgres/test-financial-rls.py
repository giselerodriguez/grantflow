#!/usr/bin/env python3
"""12B.1 RLS en el perfil consolidado. Fixtures previos, sin ejecutar sus suites."""
import copy
import importlib.util
import json
from pathlib import Path
import re
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('identity', Path(__file__).with_name('test-institutional-identity.py'))
i = importlib.util.module_from_spec(spec)
spec.loader.exec_module(i)
g,f,b,cap,sql,require,ROOT = i.g,i.f,i.b,i.cap,i.sql,i.require,i.ROOT
SCOPED = set('scope_grant project agreement commitment attestation income receipt rate_current need category_limit need_limit rule_base financial_rule revision_policy genesis_terms revision_grant closing_authority version_evidence consent transition disabled_category disabled_need partition_plan joint_member authority_mandate'.split())
PRIVATE = set('institutional_principal institutional_organization institutional_workspace institutional_membership institutional_workspace_org institutional_admin_event institutional_legacy_grant'.split())
READER = set('read_capital read_income read_genesis read_terms read_transition read_planning read_consent_usage read_partition_progress read_authority_mandates'.split())
WRITER = set('open_capital_project open_capital_project_v2 accredit_income apply_income read_receipt configure_terms register_consent apply_transition cancel_consent expire_consents register_partition_consent apply_partition'.split())
ADMIN = set('admin_set_principal admin_add_organization admin_add_workspace admin_set_membership admin_set_workspace_org admin_issue_grant admin_revoke_grant'.split())


def scoped_call(subject,fn,p,w='W',error=None):
    return g.scoped(subject,'SELECT gf_fin.'+fn+'('+b.jsonarg(p)+');',w=w,error=error)


def setup_server():
    sql(f'CREATE ROLE {g.WRITER} LOGIN; CREATE ROLE {g.READER} LOGIN; CREATE ROLE {i.ADMIN} LOGIN; GRANT gf_fin_runtime_writer TO {g.WRITER}; GRANT gf_fin_runtime_reader TO {g.READER}; GRANT gf_fin_identity_admin TO {i.ADMIN};')
    i.admin('add_organization','U1')
    for w in ('W','W2'):
        i.admin('add_workspace',w);i.admin('set_workspace_org',w,'U1',True)
    for s in ('cfg','valuer','executor','reader','outsider'):
        i.principal(s);i.member(s)
    for w in ('W','W2'):
        for sub,c,a in [('cfg','Configure','promoter'),('valuer','Consent','val'),('executor','Execute','executor'),('executor','OwnReceipt','workspace'),('reader','Read','workspace')]:
            i.issue(sub,c,a,w=w)
        v=g.shift(copy.deepcopy(b.V),g.now()-1000)
        opening,config=v['opening'],v['config']
        for p in (opening,config): p.update(workspaceId=w,projectId=g.PROJECT)
        require(scoped_call('cfg','open_capital_project_v2',opening,w)['status']=='Configured','apertura '+w)
        require(scoped_call('cfg','configure_terms',config,w)['status']=='Configured','términos '+w)


def acl(role,expected):
    q="SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='gf_fin' AND has_function_privilege("+b.literal(role)+",p.oid,'EXECUTE') ORDER BY p.proname;"
    actual=sql(q).splitlines()
    require(set(actual)==expected and len(actual)==len(expected),f'ACL funciones {role}: {actual}')
    require(sql("SELECT has_schema_privilege("+b.literal(role)+",'gf_fin','CREATE');")=='f','CREATE esquema '+role)
    # CASE protects type-specific privilege checks from planner reordering.
    q="SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND CASE WHEN c.relkind IN ('r','p') THEN (has_table_privilege("+b.literal(role)+",c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege("+b.literal(role)+",c.oid,'SELECT,INSERT,UPDATE,REFERENCES')) ELSE false END;"
    require(sql(q)=='0','ACL tabla/columna '+role)
    require(sql("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND CASE WHEN c.relkind='S' THEN has_sequence_privilege("+b.literal(role)+",c.oid,'USAGE,SELECT,UPDATE') ELSE false END;")=='0','ACL secuencia '+role)
    sql('SET ROLE gf_fin_owner;',role,'42501')


def main():
    with f.isolated():
        for path in sorted((ROOT/'infra/financial-postgres').glob('[0-9][0-9][0-9]_*.sql')):
            if 5<=int(path.name[:3])<=17: sql(path.read_text())
        setup_server()
        logical='B1-RLS-LOGICAL';b.setup(logical);logical_before=b.obs(logical)
        before=g.snapshot(); other_before=i.read('reader','W2')
        migration=(ROOT/'infra/financial-postgres/018_financial_rls.sql').read_text()
        # Preflight must reject a direct ACL; no silent normalization or partial activation.
        sql(f'GRANT SELECT ON gf_fin.project TO {g.READER};')
        sql(migration,error='P0001')
        require(sql("SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin';")=='0','migración parcial')
        sql(f'REVOKE SELECT ON gf_fin.project FROM {g.READER};')
        sql(migration)
        catalog=sql("SELECT c.relname||'|'||c.relrowsecurity::text||'|'||c.relforcerowsecurity::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND c.relkind IN ('r','p');").splitlines()
        require(set(catalog)=={t+'|true|true' for t in SCOPED|PRIVATE},'inventario RLS')
        policies=sql("SELECT c.relname||'|'||p.polname FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND p.polroles=ARRAY['gf_fin_owner'::regrole::oid] AND p.polcmd='*' AND p.polqual IS NOT NULL AND p.polwithcheck IS NOT NULL;").splitlines()
        require(set(policies)=={t+'|financial_owner_scope' for t in SCOPED}|{t+'|financial_owner_private' for t in PRIVATE},'políticas')
        require(g.snapshot()==before and i.read('reader','W2')==other_before and b.obs(logical)==logical_before,'migración alteró estado')
        print('PASS 12B.1 RLS 1 inventario 32 tablas, ENABLE/FORCE, preflight ACL y preservación Server/Logical',flush=True)

        for role,expected in [(g.READER,READER),(g.WRITER,WRITER),(i.ADMIN,ADMIN)]: acl(role,expected)
        require(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='gf_fin' AND p.prosecdef AND (p.proowner<>'gf_fin_owner'::regrole OR NOT EXISTS(SELECT 1 FROM unnest(p.proconfig) x WHERE replace(x,' ','')='search_path=pg_catalog,pg_temp'));")=='0','propietario/search_path')
        require(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE n.nspname='gf_fin' AND a.grantee=0 AND a.privilege_type='EXECUTE';")=='0','EXECUTE PUBLIC')
        for role in (g.READER,g.WRITER,i.ADMIN):
            sql('SELECT * FROM gf_fin.project;',role,'42501')
            sql('SELECT * FROM gf_fin.institutional_principal;',role,'42501')
        sql("SELECT gf_fin.admin_set_principal('"+g.principal('reader')+"',false);",g.WRITER,'42501')
        sql("SELECT gf_fin.read_capital('W','B1-SERVER');",i.ADMIN,'42501')
        print('PASS 12B.1 RLS 2 ACL exactas por rol, funciones privadas y propietario/search_path',flush=True)

        # Probe intentionally lacks workspace predicates; never part of migration/product.
        sql(f"""BEGIN; SET LOCAL ROLE gf_fin_owner;
CREATE FUNCTION gf_fin.rls_probe() RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('workspaces',(SELECT coalesce(jsonb_agg(DISTINCT workspace_id),'[]'::jsonb) FROM gf_fin.project),'grants',(SELECT coalesce(jsonb_agg(DISTINCT workspace_id),'[]'::jsonb) FROM gf_fin.scope_grant),'directory',(SELECT count(*) FROM gf_fin.institutional_principal))
$$;
CREATE FUNCTION gf_fin.rls_probe_update(w gf_fin.ident) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 DECLARE n integer; BEGIN UPDATE gf_fin.project SET last_at=last_at WHERE workspace_id=w; GET DIAGNOSTICS n=ROW_COUNT; RETURN n; END $$;
CREATE FUNCTION gf_fin.rls_probe_insert() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 INSERT INTO gf_fin.version_evidence VALUES('W2','B1-SERVER','rls-cross-insert') $$;
REVOKE ALL ON FUNCTION gf_fin.rls_probe(),gf_fin.rls_probe_update(gf_fin.ident),gf_fin.rls_probe_insert() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.rls_probe() TO {g.READER};
GRANT EXECUTE ON FUNCTION gf_fin.rls_probe_update(gf_fin.ident),gf_fin.rls_probe_insert() TO {g.WRITER}; COMMIT;""")
        for w in ('W','W2'):
            p=g.scoped('reader','SELECT gf_fin.rls_probe();',w=w,role=g.READER)
            require(p=={'workspaces':[w],'grants':[w],'directory':0},'probe '+w+': '+str(p))
        p=json.loads(sql('SELECT gf_fin.rls_probe();',g.READER));require(p=={'workspaces':[],'grants':[],'directory':0},'sin contexto')
        p=json.loads(sql("BEGIN; SET LOCAL gf.fin_workspace='W'; SET LOCAL gf.fin_principal='invalid'; SELECT gf_fin.rls_probe(); COMMIT;",g.READER));require(p=={'workspaces':[],'grants':[],'directory':0},'principal inválido')
        require(g.scoped('executor',"SELECT gf_fin.rls_probe_update('W2');")==0,'UPDATE cruzado')
        g.scoped('executor','SELECT gf_fin.rls_probe_insert();',error='42501')
        g.scoped('reader','SET LOCAL row_security=off; SELECT gf_fin.rls_probe();',role=g.READER,error='42501')
        # ACL leak simulated only in isolated fixture; no policy for reader itself.
        sql(f'GRANT SELECT ON gf_fin.project TO {g.READER};')
        require(g.scoped('reader','SELECT count(*) FROM gf_fin.project;',role=g.READER)==0,'ACL accidental expone filas')
        sql(f'REVOKE SELECT ON gf_fin.project FROM {g.READER};')
        sql('DROP FUNCTION gf_fin.rls_probe(),gf_fin.rls_probe_update(gf_fin.ident),gf_fin.rls_probe_insert();')
        print('PASS 12B.1 RLS 3 sonda sin WHERE, contexto ausente/inválido, escritura cruzada y ACL accidental',flush=True)

        # Public functions still require current grant, exact scope and Server mode.
        g.scoped('reader',"SELECT gf_fin.read_capital('W2','B1-SERVER');",role=g.READER,error='42501')
        i.read('outsider',error='42501')
        g.scoped('reader',"SELECT gf_fin.read_capital('W','B1-RLS-LOGICAL');",role=g.READER,error='42501')
        sql("SELECT gf_fin.read_capital('W','B1-SERVER');",g.READER,'42501')
        require(b.obs(logical)==logical_before,'Logical alterado')
        raw=sql("BEGIN; SET LOCAL gf.fin_workspace='W'; SET LOCAL gf.fin_principal="+b.literal(g.principal('reader'))+"; SELECT gf_fin.read_capital('W','B1-SERVER'); COMMIT; SELECT coalesce(current_setting('gf.fin_principal',true),'')='' AND coalesce(current_setting('gf.fin_workspace',true),'')=''; BEGIN; SET LOCAL gf.fin_workspace='W2'; ROLLBACK; SELECT coalesce(current_setting('gf.fin_workspace',true),'')='';",g.READER).splitlines()
        require(len(raw)==3 and json.loads(raw[0])['workspaceId']=='W' and raw[1:]==['t','t'],'contexto local residual')
        print('PASS 12B.1 RLS 4 permisos vigentes, ámbito, reloj y contexto local tras COMMIT/ROLLBACK',flush=True)

        p=g.valuation(2,0);g.register(p,'rls-fresh');r=g.apply(p,'rls-fresh')
        require(r['successor']=='1' and g.receipt('executor',p['requestId'])==r,'mutación autorizada')
        require(i.read('reader','W2')==other_before,'alteración workspace ajeno')
        p2=g.valuation(3,1);g.register(p2,'rls-race');before=g.snapshot();app='gf-b1-rls-revoke-first'
        held='BEGIN; DO $$ BEGIN PERFORM gf_fin.admin_set_principal('+b.literal(g.principal('valuer'))+',false); END $$;'
        worker=g.scoped_stmt('executor',g.transition_stmt(p2,'rls-race'),app=app)
        result=i.hold_then_race(i.ADMIN,held,g.WRITER,worker,app)
        require(result.returncode!=0 and re.search(r'ERROR:\s+P0001:\s+consent_revoked',result.stderr),'revocación bajo RLS: '+result.stderr[:500])
        require(g.snapshot()==before and i.count_grants('valuer')==0,'revocación o rechazo incompleto')
        i.principal('valuer');i.issue('valuer','Consent','val');g.expect_revoked(p2,'rls-race')
        g.register(p2,'rls-new');require(g.apply(p2,'rls-new')['successor']=='2','consentimiento nuevo')
        require(i.read('reader','W2')==other_before,'efecto en W2')
        print('PASS 12B.1 RLS 5 ejecución y recibo, revocación concurrente multiámbito y no replay',flush=True)
        # Un segundo workspace con el mismo projectId conserva su propia
        # contabilidad; recorrer también acreditación/ingreso/liquidación real.
        w='W2'; stable=g.snapshot()
        for sub in ('funder','approver'):
            i.principal(sub);i.member(sub)
        for sub,c,a in [('cfg','Accredit','source'),('funder','Write','uni'),('funder','Consent','uni'),('approver','Consent','auth')]:
            i.issue(sub,c,a,w=w)
        at=g.now(); proof=cap.proof('RLS-I',20,w=w,p=g.PROJECT,ref='rls-W2-income',at=at)
        require(scoped_call('cfg','accredit_income',proof,w)['status']=='Accredited','acreditación con RLS')
        at=g.now(); income=cap.command('RLS-I',amount=20,w=w,p=g.PROJECT,at=at)
        income.update(validFrom=str(at),validUntil=str(at+300000))
        require(scoped_call('funder','apply_income',income,w)['status']=='Accounted','ingreso con RLS')
        at=g.now(); order=copy.deepcopy(b.V['transitions'][0][0]);order.update(workspaceId=w,projectId=g.PROJECT,expectedHead='1',requestId='rls-settle',orderId='rls-order',at=str(at),validUntil=str(at+60000));order['lines'][0]['commitmentVersion']='1'
        for sub,actor,e in [('funder','uni','rls-uni'),('approver','auth','rls-auth')]:
            scoped_call(sub,'register_consent',dict(actorId=actor,evidenceId=e,validFrom=str(at),validUntil=str(at+60000),command=order),w)
        r=g.scoped('executor','SELECT gf_fin.apply_transition('+b.jsonarg(order)+','+b.jsonarg(['rls-uni','rls-auth'])+');',w=w)
        c=i.read('reader',w);require(r['successor']=='2' and [c[k] for k in ('capital','disbursed','returned','remaining','recognized')]==['20','5','0','15','30'],'conservación W2')
        require(g.receipt('executor','rls-settle',w=w,context=w)==r and g.receipt('executor','rls-settle') is None,'recibos homónimos por workspace')
        require(g.snapshot()==stable,'liquidación W2 alteró W')
        print('PASS 12B.1 RLS 6 acreditación, ingreso, liquidación y recibos aislados con proyecto homónimo',flush=True)
    print('PASS 12B.1 RLS 6/6 grupos aislamiento financiero; no aceptación productiva',flush=True)


if __name__=='__main__': main()
