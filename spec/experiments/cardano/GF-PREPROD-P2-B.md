# GF-PREPROD-P2-B — Apertura efectiva

**Resultado:** `observed_and_checked`, 2026-12-11, Cardano preprod (magic 1), epoch 330.

## Evidencia y continuidad

- `runs/preprod-opening-submit-2026-12-11T14-38-43-631Z.json` SHA-256 `feccb0a2cc6698af0723829dec8224d19d8dfc82c757af941cb64f5c52298afc`.
- P2-A SHA-256 `57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca`.
- P1 conciliado SHA-256 `4191dd336abafbb30b3dde3a05c7cfde905ff3172561b5c365154491e3aac50a`.
- CBOR firmado SHA-256 `70f8ac81a33ef9f412fe46c6ac52501f37b677a1a2fa138a15b2f93fef767135`.
- Transacción `9324ecc69b330f034442fe2c942b949f5dcf834dae93dcbea4a603532143ad79`, bloque 5516881, slot 141316728.
- Policy `98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc`.
- Dirección `addr_test1wzvw5edlh94j9jkhdxt4we7tufpxmy76ys6hwv3v80krf0q2l3ez5`.

## Auditoría independiente

Decodificación CBOR: cuerpo igual al candidato P2-A; hash Blake2b-256 coincidente; testigos Plutus y redeemer idénticos; única firma Ed25519 válida, hash de clave igual al opener. SHA-256 del CBOR firmado coincidente. Datums y hashes de los tres estados vivos coinciden con el cuerpo; tokens de estado y referencias correctos. Los siete controles registrados resultan verdaderos. Se conserva el colateral de 10 ADA y los UTxOs de infraestructura y reserva. No se materializa la salida de devolución de colateral de una ejecución exitosa. Saldo externo 9.984,092296 ADA; custodia 15 ADA; principal 0; comisiones acumuladas 0,907704 ADA.

| Métrica | Valor |
|---|---:|
| Comisión (lovelace) | 733667 |
| Tamaño firmado local | 12129 B |
| Tamaño indexado | 12128 B |
| Memoria | 547506 |
| CPU | 180556989 |
| Firma | 26,367 ms |
| POST | 437,205 ms |
| Desde aceptación hasta primera observación | 12,246 s |
| Desde aceptación hasta conciliación | 19,844 s |
| Duración total | 23,776 s |
| Lecturas REST instrumentadas | 16 |

La diferencia de un byte no se atribuye todavía. La observación es evidencia del proveedor, no una verificación por un nodo independiente ni garantía de finalidad irreversible. Una muestra no estima p95/p99. No se midieron SQL, contención o concurrencia. Se preservó el laboratorio Yaci.
