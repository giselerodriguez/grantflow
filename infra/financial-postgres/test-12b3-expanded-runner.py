#!/usr/bin/env python3
"""Regresión dirigida del wiring Python→Node; no Docker, SQL ni HTTP reales."""
import builtins
from contextlib import ExitStack, redirect_stdout
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import symtable
import sys
import unittest
from unittest.mock import MagicMock, patch

sys.dont_write_bytecode = True
PATH = Path(__file__).with_name('benchmark-financial-expanded.py')
spec = importlib.util.spec_from_file_location('expanded_runner', PATH)
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class RunnerTest(unittest.TestCase):
    def test_global_dependencies(self):
        """Incluye nombres globales usados en funciones, no sólo compilación."""
        root = symtable.symtable(PATH.read_text(), str(PATH), 'exec')
        known = set(vars(runner)) | set(vars(builtins))
        def walk(table):
            for symbol in table.get_symbols():
                if symbol.is_global() and symbol.is_referenced():
                    self.assertIn(symbol.get_name(), known)
            for child in table.get_children():
                walk(child)
        walk(root)
        self.assertIs(runner.i, runner.baseline.i)
        self.assertEqual(runner.i.ADMIN, 'b1_identity_admin')

    def exercise(self, mode, *, bad_port=False, bad_node=False, optimized=False):
        before = {'walLsn': '0/100', 'deadlocks': 0}
        after = {'walLsn': '0/200', 'deadlocks': 0}
        isolated = MagicMock()
        passwords = {k: str(n) * 64 for n, k in enumerate(('reader', 'writer', 'admin'), 1)}
        output = io.StringIO()
        with ExitStack() as stack:
            def mock(obj, name, **kw):
                return stack.enter_context(patch.object(obj, name, **kw))
            mock(sys, 'argv', new=[str(PATH), mode]+(['--partition-sql','optimized'] if optimized else []))
            isolate = mock(runner.f, 'isolated', return_value=isolated)
            sql = mock(runner, 'sql', return_value='256')
            setup = mock(runner.r, 'setup_server')
            settings = mock(runner, 'settings')
            storage = mock(runner, 'storage', side_effect=[before, after])
            mock(runner.secrets, 'token_hex', side_effect=list(passwords.values()))
            port = mock(runner.cap, 'run', return_value=subprocess.CompletedProcess([], 0, '0.0.0.0:5432\n' if bad_port else '127.0.0.1:5432\n', ''))
            node = mock(runner.subprocess, 'run', return_value=subprocess.CompletedProcess([], int(bad_node), stderr='FAIL EXPANDED start runtime' if bad_node else ''))
            plans = mock(runner, 'plan_samples')
            stack.enter_context(redirect_stdout(output))
            if bad_port or bad_node:
                with self.assertRaises(RuntimeError) as cm:
                    runner.main()
                self.assertIn('puerto no loopback' if bad_port else 'orquestador falló', str(cm.exception))
            else:
                runner.main()
            isolate.assert_called_once_with(perf=True, runtime=True)
            isolated.__enter__.assert_called_once()
            isolated.__exit__.assert_called_once()
            setup.assert_called_once_with()
            settings.assert_called_once_with()
            port.assert_called_once_with(['docker', 'port', runner.cap.NAME, '5432/tcp'])
            # Migraciones reales leídas, pero nunca ejecutadas en este doble.
            migrations = [next((runner.ROOT/'infra/financial-postgres').glob(f'{n:03d}_*.sql')).read_text() for n in range(5,22)]
            if optimized:migrations.append((runner.ROOT/'infra/financial-postgres/022_partition_descriptor_reuse.sql').read_text())
            n=len(migrations)
            self.assertEqual([c.args[0] for c in sql.call_args_list[:n]], migrations)
            self.assertIn('"variant":"'+('optimized' if optimized else 'baseline')+'"', output.getvalue().replace(' ',''))
            roles = {'reader': runner.g.READER, 'writer': runner.g.WRITER, 'admin': runner.baseline.i.ADMIN}
            self.assertEqual([c.args[0] for c in sql.call_args_list[n:n+3]], [f'ALTER ROLE {role} PASSWORD {runner.b.literal(passwords[k])};' for k,role in roles.items()])
            if bad_port:
                node.assert_not_called()
            else:
                node.assert_called_once()
                args, kw = node.call_args
                self.assertEqual(args, (['node','off-chain/persistence-postgres/benchmarks/gf12b3-expanded-runtime.mjs'],))
                self.assertEqual(json.loads(kw['input']), dict(mode=mode, container=runner.cap.NAME, port=5432, database=runner.cap.DB, passwords=passwords, **roles))
                self.assertEqual(kw['cwd'], runner.ROOT)
                self.assertEqual(kw['timeout'], 1200)
                self.assertEqual(kw['stderr'], subprocess.PIPE)
                self.assertTrue(kw['text'])
            if bad_port or bad_node:
                plans.assert_not_called()
                self.assertEqual(storage.call_count, 1)
                self.assertNotIn('PASS 12B.3 EXPANDED', output.getvalue())
            else:
                plans.assert_called_once_with(mode)
                self.assertEqual(storage.call_count, 2)
                self.assertIn('PASS 12B.3 EXPANDED '+mode+' completo', output.getvalue())
                self.assertEqual(after['walBytesDelta'], 256)
                self.assertEqual(after['deadlocksDelta'], 0)
            for value in passwords.values():
                self.assertNotIn(value, output.getvalue())

    def test_dense(self): self.exercise('dense')
    def test_partition(self): self.exercise('partition')
    def test_partition_optimized(self): self.exercise('partition', optimized=True)
    def test_optimized_only_partition(self):
        with patch.object(sys,'argv',[str(PATH),'dense','--partition-sql','optimized']), patch.object(runner.f,'isolated') as isolate:
            with self.assertRaises(SystemExit):runner.main()
            isolate.assert_not_called()
    def test_history(self): self.exercise('history')
    def test_non_loopback_fails_closed(self): self.exercise('dense', bad_port=True)
    def test_node_failure_is_not_pass(self): self.exercise('dense', bad_node=True)


if __name__ == '__main__':
    unittest.main(verbosity=2)
