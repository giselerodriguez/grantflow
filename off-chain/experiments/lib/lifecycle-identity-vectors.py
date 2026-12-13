"""Generador independiente de vectores B1: stdlib Python, sin SDK ni claves."""
import hashlib
import json


def head(major, n):
    if n < 24:
        return bytes([major * 32 + n])
    for tag, length in [(24, 1), (25, 2), (26, 4), (27, 8)]:
        if n < 2 ** (8 * length):
            return bytes([major * 32 + tag]) + n.to_bytes(length, 'big')
    raise ValueError(n)


def encode(d):
    if isinstance(d, int):
        return head(0, d)
    if isinstance(d, bytes):
        if len(d) <= 64:
            return head(2, len(d)) + d
        return b'\x5f' + b''.join(encode(d[i:i + 64]) for i in range(0, len(d), 64)) + b'\xff'
    alt, fields = d
    return head(6, 121 + alt) + (b'\x9f' + b''.join(map(encode, fields)) + b'\xff' if fields else b'\x80')


def rec(*fields):
    return (0, fields)


def digest(raw):
    return hashlib.blake2b(raw, digest_size=32).digest()


def named(domain, value):
    return rec(domain.encode('ascii'), value)


def vec(name, kind, inputs, data):
    raw = encode(data)
    h = digest(raw)
    preimages = [raw.hex()]
    expected = h.hex()
    if kind in ('agreement', 'need'):
        label = kind.upper()
        payloads = [encode(named(f'GRANTFLOW/DUAL/{label}/V1', h)), encode(named(f'GRANTFLOW/DUAL/{label}-REGISTRY/V1', h))]
        preimages.extend(p.hex() for p in payloads)
        expected = dict(key=h.hex(), financialToken=digest(payloads[0]).hex(), registryToken=digest(payloads[1]).hex())
    return dict(name=name, kind=kind, input=inputs, preimages=preimages, expected=expected)


def vectors():
    funder = bytes.fromhex('11' * 28)
    for n in [1, 64, 65, 128]:
        ref = bytes(range(n))
        yield vec(f'agreement_{n}', 'agreement', dict(funder=funder.hex(), reference=ref.hex()), rec(b'GRANTFLOW/AGREEMENT/IDENTITY/V1', funder, ref))
    for ns, ref, label in [(b'AB', b'C', 'boundary_ab_c'), (b'A', b'BC', 'boundary_a_bc')] + [(bytes(range(64)), bytes(range(n)), f'need_{n}') for n in [1, 64, 65, 128]]:
        yield vec(label, 'need', dict(namespace=ns.hex(), reference=ref.hex()), rec(b'GRANTFLOW/OBLIGATION/V1', ns, ref))
    tx = bytes(range(32))
    for i in [0, 23, 24, 255, 256, 65535]:
        yield vec(f'commitment_{i}', 'commitment', dict(txHash=tx.hex(), outputIndex=i), named('GRANTFLOW/DUAL/COMMITMENT/V1', rec(tx, i)))
    roles = ['opener', 'agreementIssuer', 'needIssuer', 'agreementReviser', 'authorizationAuthority', 'rateAuthority']
    values = [bytes([i]) * 28 for i in range(1, 7)]
    for closer in [None, bytes([7]) * 28]:
        m = dict(version='1', seed=dict(txHash=tx.hex(), outputIndex=24), agreementHash='aa' * 32, **dict(zip(roles, [v.hex() for v in values])), earlyCloser=closer.hex() if closer else None)
        payload = rec(1, rec(tx, 24), bytes.fromhex(m['agreementHash']), *values, rec(closer) if closer else (1, ()))
        yield vec('manifest_some' if closer else 'manifest_none', 'manifest', m, named('GRANTFLOW/DUAL/LIFECYCLE-MANIFEST/V1', payload))


if __name__ == '__main__':
    print(json.dumps(dict(profile='dual-lifecycle-identity/v1', vectors=list(vectors())), indent=2))
