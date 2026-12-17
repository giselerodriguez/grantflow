#!/usr/bin/env python3
"""Wiring y precondiciones del instrumento integrado, sin PostgreSQL/Docker."""
import builtins
from contextlib import ExitStack,redirect_stdout
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import symtable
import sys
import unittest
from unittest.mock import MagicMock,patch
sys.dont_write_bytecode=True
PATH=Path(__file__).with_name('audit-financial-integrated.py')
spec=importlib.util.spec_from_file_location('audit',PATH)
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
class AuditTest(unittest.TestCase):
    def test_globals(self):
        def walk(t):
            for s in t.get_symbols():
                if s.is_global() and s.is_referenced():self.assertIn(s.get_name(),set(vars(a))|set(vars(builtins)))
            for c in t.get_children():walk(c)
        walk(symtable.symtable(PATH.read_text(),str(PATH),'exec'))
    def test_migration_inventory(self):
        c,f=a.migrations('control'),a.migrations('final');self.assertEqual(len(c),21);self.assertEqual(len(f),23);self.assertEqual(f[:21],c)
        before,after=a.expected_bodies(c),a.expected_bodies(f);self.assertEqual(set(before),{'partition_selection','expire_consents_detail'});self.assertEqual(set(after),set(before)|{'partition_registered_descriptor'});self.assertTrue(all(before[k]!=after[k] for k in before))
    def test_catalog_acceptance(self):
        paths=a.migrations('final');protected=set(a.r.SCOPED)|set(a.r.PRIVATE)|{'operational_receipt'}
        with patch.object(a,'sql',side_effect=[json.dumps(a.expected_bodies(paths)),'\n'.join(sorted(protected))]),redirect_stdout(io.StringIO()) as o:a.catalog(paths)
        self.assertIn('"forceRls":33',o.getvalue())
    def test_catalog_rejects_stale(self):
        with patch.object(a,'sql',return_value=json.dumps(a.expected_bodies(a.migrations('control')))):
            with self.assertRaisesRegex(RuntimeError,'cuerpos'):a.catalog(a.migrations('final'))
    def test_catalog_rejects_rls(self):
        paths=a.migrations('final')
        with patch.object(a,'sql',side_effect=[json.dumps(a.expected_bodies(paths)),'project']):
            with self.assertRaisesRegex(RuntimeError,'FORCE RLS'):a.catalog(paths)
    def run_variant(self,variant,*,bad_port=False,bad_node=False):
        paths=a.migrations(variant);base={'walLsn':'0/100','deadlocks':0};end={'walLsn':'0/200','deadlocks':0};isolated=MagicMock();o=io.StringIO()
        with ExitStack() as stack:
            def m(obj,n,**kw):return stack.enter_context(patch.object(obj,n,**kw))
            m(sys,'argv',new=[str(PATH),variant]);iso=m(a.f,'isolated',return_value=isolated);q=m(a,'sql',side_effect=lambda query:'0' if query.startswith('SELECT deadlocks') else '256');catalog=m(a,'catalog');setup=m(a.r,'setup_server');m(a.e,'settings');m(a.e,'storage',side_effect=[base,end]);m(a.secrets,'token_hex',side_effect=['1'*64,'2'*64,'3'*64]);m(a.cap,'run',return_value=subprocess.CompletedProcess([],0,'0.0.0.0:5432' if bad_port else '127.0.0.1:5432',''));node=m(a.subprocess,'run',return_value=subprocess.CompletedProcess([],int(bad_node),stderr='FAIL EXPANDED integrated-mixed assertion' if bad_node else ''));plans=m(a.e,'plan_samples');locks=m(a.e.baseline,'locks');stack.enter_context(redirect_stdout(o))
            if bad_node or bad_port:
                with self.assertRaises(RuntimeError):a.main()
                plans.assert_not_called();locks.assert_not_called();self.assertNotIn('PASS 12B.3 INTEGRATED',o.getvalue())
            else:
                a.main();plans.assert_called_once_with('integrated');self.assertEqual(catalog.call_count,2 if variant=='final' else 1);self.assertEqual(locks.call_count,int(variant=='final'));self.assertIn('PASS 12B.3 INTEGRATED '+variant,o.getvalue())
            iso.assert_called_once_with(perf=True,runtime=True);isolated.__exit__.assert_called_once();setup.assert_called_once();self.assertEqual([x.args[0] for x in q.call_args_list[:len(paths)-4]],[p.read_text() for p in paths[4:]])
            if bad_port:node.assert_not_called()
            else:
                node.assert_called_once();kw=node.call_args.kwargs;self.assertEqual(json.loads(kw['input'])['variant'],variant);self.assertEqual(kw['env']['GF_BENCH_FINANCIAL_COMPUTE'],'worker' if variant=='final' else 'direct');self.assertEqual(kw['env']['GF_BENCH_FINANCIAL_OBSERVATION'],'object');self.assertEqual(kw['timeout'],1200)
            for k in ('1','2','3'):self.assertNotIn(k*64,o.getvalue())
    def test_control(self):self.run_variant('control')
    def test_final(self):self.run_variant('final')
    def test_non_loopback(self):self.run_variant('final',bad_port=True)
    def test_failed_node(self):self.run_variant('final',bad_node=True)
if __name__=='__main__':unittest.main(verbosity=2)
