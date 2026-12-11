# GF-CARDANO-011D — Liquidación efectiva de ORDER-006

**Objeto:** verificar aceptación e inclusión observada del candidato auditado en 011C, en devnet magic 42. No cambiar contrato, parámetros, orden ni selección financiera. No faucet. No uso en red pública.

Ejecutar desde `off-chain`: `node experiments/reference-script-settlement.mjs --settle-devnet`.

La prueba verifica la cadena de evidencias, los cinco fingerprints, los parámetros, la referencia y el SHA-256 de 011C. Reconstruye el candidato mediante el constructor ya utilizado; cualquier diferencia de CBOR, hash, comisión o presupuesto aborta antes de firmar. Las billeteras A/B/C firman independientemente con sus identidades locales existentes; no se leen claves de D. Se conserva el CBOR firmado para auditoría independiente. El tamaño firmado debe ser 5733 bytes. Se verifica nuevamente el estado antes del envío, con barrera persistente de intento exclusivo fuera del repositorio. No repetir automáticamente ante incertidumbre. La evidencia registra el hash antes de enviar, no los secretos.

Esperado: 9 entradas ordinarias (8 script, 1 C), 2 referencias de solo lectura, 9 estados sucesores, 4 pagos, cambio de C 24473284 lovelace. Comisión 1540380, 22 estados activos y custodia 124000000, depósitos técnicos 110000000, saldo financiero 14000000. A/B/D externas y colateral C intactos. Verificación de firmas y CBOR independiente posterior al resultado. Cualquier inconsistencia posterior al envío obliga a conciliar, nunca a repetir. Inclusión observada no equivale a finalidad.

Limitación: revisión estática y sintaxis solamente fuera del devnet; no se ha ejecutado el nuevo script. La igualdad byte a byte y el tamaño exacto son guardas experimentales conservadoras, no requisitos generales del protocolo.
