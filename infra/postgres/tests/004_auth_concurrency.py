#!/usr/bin/env python3
"""GF-CORE-08D1C2A: sesiones PostgreSQL reales, sin dependencias Python externas."""
import queue
import subprocess
import threading
import time
import uuid
from contextlib import ExitStack

COMMAND = ['docker', 'exec', '-i', 'grantflow-postgres', 'psql', '-X', '-qAt',
           '-v', 'ON_ERROR_STOP=1', '-U', 'gf_admin', '-d', 'grantflow_lab']


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


class Session:
    """Un psql persistente y una sola orden pendiente; marcadores fuera de SQL."""
    def __init__(self):
        self.proc = subprocess.Popen(COMMAND, stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                     text=True, bufsize=1)
        self.lines = queue.Queue()
        self.pending = None
        self.thread = threading.Thread(target=self._read, daemon=True)
        self.thread.start()

    def _read(self):
        for line in self.proc.stdout:
            self.lines.put(line.rstrip('\r\n'))
        self.lines.put(None)

    def __enter__(self):
        try:
            result = self.run("SET search_path=pg_catalog; SET statement_timeout='20s'; "
                              "SET lock_timeout='15s'; SET idle_in_transaction_session_timeout='30s'; "
                              "SELECT current_database(),current_user,pg_backend_pid();")
            require(len(result) == 1, f'identidad inesperada: {result}')
            db, role, pid = result[0].split('|')
            require((db, role) == ('grantflow_lab', 'gf_admin'), 'instancia incompatible')
            self.pid = int(pid)
            return self
        except BaseException:
            self.close()
            raise

    def __exit__(self, *exc):
        self.close()

    def send(self, sql):
        require(self.pending is None, 'orden pendiente')
        self.pending = 'GF_END_' + uuid.uuid4().hex
        self.proc.stdin.write(sql + '\n\\echo ' + self.pending + '\n')
        self.proc.stdin.flush()

    def finish(self, timeout=22):
        require(self.pending is not None, 'sin orden pendiente')
        deadline = time.monotonic() + timeout
        result = []
        while True:
            try:
                line = self.lines.get(timeout=max(0, deadline - time.monotonic()))
            except queue.Empty as exc:
                raise RuntimeError(f'timeout psql pid={self.pid if hasattr(self, "pid") else "?"}') from exc
            if line is None:
                raise RuntimeError(f'psql termino antes del marcador: {result}')
            if line == self.pending:
                self.pending = None
                return result
            result.append(line)

    def run(self, sql, timeout=22):
        self.send(sql)
        return self.finish(timeout)

    def one(self, sql, expected):
        result = self.run(sql)
        require(result == [expected], f'esperado {expected!r}, recibido {result!r}')

    def close(self):
        # Cerrar stdin ordenadamente: psql termina y revierte transacciones abiertas.
        try:
            self.proc.stdin.close()
        except (BrokenPipeError, OSError):
            pass
        try:
            self.proc.wait(timeout=24)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait(timeout=5)
        self.thread.join(timeout=2)
        self.proc.stdout.close()


def blocked(observer, waiter, holder):
    """No presupone orden por sleep: exige evidencia del bloqueador exacto."""
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        result = observer.run(f'SELECT {holder.pid} = ANY(pg_blocking_pids({waiter.pid}));', timeout=3)
        if result == ['t']:
            print(f'LOCK_OBSERVED waiter={waiter.pid} holder={holder.pid}', flush=True)
            return
        require(result == ['f'], f'pg_blocking_pids: {result}')
        time.sleep(0.025)  # sondeo acotado, no sincronización por demora supuesta
    raise RuntimeError(f'no se observo bloqueo waiter={waiter.pid} holder={holder.pid}')


def begin_writer(s):
    s.one('BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE; SET LOCAL ROLE gf_lab_writer; SELECT current_user;', 'gf_lab_writer')


def begin_admin(s):
    s.one('BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE; SELECT current_user;', 'gf_admin')


def empty(s, sql):
    require(s.run(sql) == [], f'resultado inesperado de {sql}')


def campaign():
    token = uuid.uuid4().hex
    wa, wb = str(uuid.uuid4()), str(uuid.uuid4())
    pa, pb = 'fixture:d1c2a:' + token + ':a', 'fixture:d1c2a:' + token + ':b'
    label = 'GF-CORE-08D1C2A:' + token
    print(f'FIXTURE token={token} workspace_a={wa} workspace_b={wb}', flush=True)
    # Los únicos valores interpolados proceden de UUID generados aquí o constantes cerradas.
    # No se acepta SQL, identificadores o valores externos como entrada.
    def check(w=wa, p=pa, capability='simulate', lock=True):
        name = 'auth_lock_write' if lock else 'auth_check'
        return f"SELECT gf_lab.{name}('{w}'::uuid,'{p}','{capability}');"
    grant = f"workspace_id='{wa}' AND principal_id='{pa}'"
    revoke = f'UPDATE gf_lab.auth_workspace_grant SET can_simulate=false WHERE {grant} RETURNING 1;'
    restore = f'UPDATE gf_lab.auth_workspace_grant SET can_simulate=true WHERE {grant} RETURNING 1;'
    disable = f"UPDATE gf_lab.auth_principal SET active=false WHERE principal_id='{pa}' RETURNING 1;"
    enable = f"UPDATE gf_lab.auth_principal SET active=true WHERE principal_id='{pa}' RETURNING 1;"
    created = False
    try:
        with Session() as obs:
            obs.one("SELECT count(*) FROM gf_lab.schema_migration;", '3')
            obs.one("SELECT count(*) FROM gf_lab.schema_migration WHERE (version,sha256) IN ("
                    "(1,'2721602d00628a95c9a68784e89002efd39e03c79a0765bffa505cd4539bf7fc'),"
                    "(2,'8cd3c16383f3fb4eb7ac982f42c0c6c2b0e33d02541ec149a65500953e1e87c4'),"
                    "(3,'6efb7f61d794ff43c11dd391a3c65aebc9ece8e8b8be52472793081671200714'));", '3')
            # Fixture visible para otras sesiones. No reutilizar ni sobreescribir filas existentes.
            empty(obs, f"BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('{wa}','{label}'),('{wb}','{label}'); "
                  f"INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('{pa}',true),('{pb}',true); "
                  "INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES "
                  f"('{wa}','{pa}',true,true,true,true,true),('{wb}','{pa}',true,true,true,true,true),('{wa}','{pb}',true,true,true,true,true); COMMIT;")
            created = True
            with ExitStack() as stack:
                writer, admin, other = [stack.enter_context(Session()) for _ in range(3)]
                require(len({obs.pid, writer.pid, admin.pid, other.pid}) == 4, 'sesiones no independientes')
                print(f'SESSIONS observer={obs.pid} writer={writer.pid} admin={admin.pid} other={other.pid}', flush=True)
                # 01: escritor primero, revocación de capacidad espera al commit.
                begin_writer(writer); writer.one(check(), 't')
                begin_admin(admin); admin.send(revoke); blocked(obs, admin, writer)
                empty(writer, 'COMMIT;'); require(admin.finish() == ['1'], 'revocacion sin fila')
                empty(admin, 'COMMIT;')
                begin_writer(writer); writer.one(check(), 'f'); empty(writer, 'ROLLBACK;')
                obs.one(restore, '1')
                print('PASS C2A-01 escritor primero y revocacion posterior', flush=True)
                # 02: administrador primero, guard debe reexaminar versión vigente.
                for column, capability in [('can_simulate', 'simulate'), ('can_read', 'simulate'),
                                           ('active', 'simulate'), ('can_retire', 'retire')]:
                    begin_admin(admin)
                    admin.one(f'UPDATE gf_lab.auth_workspace_grant SET {column}=false WHERE {grant} RETURNING 1;', '1')
                    begin_writer(writer); writer.send(check(capability=capability)); blocked(obs, writer, admin)
                    empty(admin, 'COMMIT;'); require(writer.finish() == ['f'], f'autorizacion obsoleta: {column}')
                    empty(writer, 'ROLLBACK;')
                    obs.one(f'UPDATE gf_lab.auth_workspace_grant SET {column}=true WHERE {grant} RETURNING 1;', '1')
                print('PASS C2A-02 revocacion primero deniega escritura', flush=True)
                # 03: dos escritores comparten locks aun en el mismo principal y grant.
                begin_writer(writer); writer.one(check(), 't')
                begin_writer(other); other.one(check(capability='retire'), 't')
                empty(other, 'COMMIT;'); empty(writer, 'COMMIT;')
                print('PASS C2A-03 locks compartidos compatibles', flush=True)
                # 04: desactivación global en ambos órdenes, incluso en otro ámbito.
                begin_writer(writer); writer.one(check(wb), 't')
                begin_admin(admin); admin.send(disable); blocked(obs, admin, writer)
                empty(writer, 'COMMIT;'); require(admin.finish() == ['1'], 'desactivacion sin fila')
                empty(admin, 'COMMIT;'); begin_writer(other); other.one(check(), 'f'); empty(other, 'ROLLBACK;')
                obs.one(enable, '1')
                begin_admin(admin); admin.one(disable, '1')
                begin_writer(writer); writer.send(check(wb)); blocked(obs, writer, admin)
                empty(admin, 'COMMIT;'); require(writer.finish() == ['f'], 'principal obsoleto')
                empty(writer, 'ROLLBACK;'); obs.one(enable, '1')
                print('PASS C2A-04 desactivacion global serializada en ambos ordenes', flush=True)
                # 05: otro workspace del mismo principal y otro principal del mismo workspace.
                begin_admin(admin); admin.one(revoke, '1')
                begin_writer(other); other.one(check(wb), 't'); empty(other, 'COMMIT;')
                begin_writer(other); other.one(check(wa, pb), 't'); empty(other, 'COMMIT;')
                empty(admin, 'COMMIT;'); obs.one(restore, '1')
                print('PASS C2A-05 concesiones independientes sin bloqueo global', flush=True)
                # 06: rollback de escritor libera locks y permite revocación.
                begin_writer(writer); writer.one(check(), 't')
                begin_admin(admin); admin.send(revoke); blocked(obs, admin, writer)
                empty(writer, 'ROLLBACK;'); require(admin.finish() == ['1'], 'revocacion sin fila')
                empty(admin, 'COMMIT;'); obs.one(restore, '1')
                print('PASS C2A-06 rollback escritor libera autoridad', flush=True)
                # 07: revocación abortada no priva de autorización.
                begin_admin(admin); admin.one(revoke, '1')
                begin_writer(writer); writer.send(check()); blocked(obs, writer, admin)
                empty(admin, 'ROLLBACK;'); require(writer.finish() == ['t'], 'revocacion abortada efectiva')
                empty(writer, 'COMMIT;')
                print('PASS C2A-07 rollback de revocacion conserva autoridad', flush=True)
                # 08: una comprobación previa no retiene locks de autorización ni autoriza commit futuro.
                begin_writer(writer); writer.one(check(lock=False), 't')
                obs.one(revoke, '1')
                writer.one(check(), 'f'); empty(writer, 'ROLLBACK;'); obs.one(restore, '1')
                print('PASS C2A-08 comprobacion inicial no sustituye revalidacion', flush=True)
    finally:
        # Sólo eliminar filas del fixture propio. Si el COMMIT de aprovisionamiento fue
        # incierto, no borrar filas que no podemos atribuir inequívocamente al fixture.
        if created:
            with Session() as cleanup:
                empty(cleanup, f"BEGIN; DELETE FROM gf_lab.auth_workspace_grant WHERE workspace_id IN ('{wa}','{wb}') AND principal_id IN ('{pa}','{pb}'); "
                      f"DELETE FROM gf_lab.auth_principal WHERE principal_id IN ('{pa}','{pb}'); "
                      f"DELETE FROM gf_lab.workspace WHERE workspace_id IN ('{wa}','{wb}') AND label='{label}'; COMMIT;")
                cleanup.one(f"SELECT (SELECT count(*) FROM gf_lab.workspace WHERE workspace_id IN ('{wa}','{wb}')) + (SELECT count(*) FROM gf_lab.auth_principal WHERE principal_id IN ('{pa}','{pb}')) + (SELECT count(*) FROM gf_lab.auth_workspace_grant WHERE workspace_id IN ('{wa}','{wb}') OR principal_id IN ('{pa}','{pb}'));", '0')
                print('CLEANUP fixture eliminado y ausencia verificada', flush=True)
        else:
            print('CLEANUP aprovisionamiento no confirmado; inspeccionar IDs impresos si hubo fallo', flush=True)
    print('PASS C2A-09 limpieza sin residuos', flush=True)


if __name__ == '__main__':
    campaign()
