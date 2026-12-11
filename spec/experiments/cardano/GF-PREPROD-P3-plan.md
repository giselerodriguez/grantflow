# GF-PREPROD-P3 — Publicación del reference script

## Alcance

Publicación de la misma instancia Plutus V3 de P2-A/P2-B como salida con reference script. No ejecuta Plutus, no acuña activos, no gasta estados contractuales. Consume exclusivamente el UTxO de infraestructura P1 #1 (80 ADA). Se usa la dirección de la billetera opener existente: es una separación por rol de UTxO, no por autoridad. La referencia debe quedar excluida de selección de entradas ordinarias futuras; el opener puede gastarla, por lo que no es una referencia inmutable.

## Precondiciones y controles

SHA-256 de P1, P2-A, P2-B y blueprint fijados. Magic 1, parámetros concordantes, wallet y proyecto vivos iguales a P2-B. Código aplicado recuperado de P2-A y hash de script comprobado. `minCoin` debe reproducir 49.383.980 lovelace. CBOR con entrada única de infraestructura, dos salidas propias (referencia exacta y cambio), comisión inferior a 1 ADA, sin mint, colateral ni redeemers; firma Ed25519 verificada y comisión lineal exacta. Se escribe evidencia y marcador exclusivo antes del único POST. Observación repetida hasta conciliar ambos endpoints y preservar el proyecto. Los tiempos de cada intento se conservan.

## Ejecución

```bash
cd ~/proyectos/grantflow/off-chain
node experiments/preprod-reference-publication.mjs --publish-preprod
```

Si hay envío incierto o falta de conciliación, no reenviar:

```bash
node experiments/preprod-reference-publication.mjs --observe-preprod
```

La evidencia se escribe en `spec/experiments/cardano/runs/preprod-reference-publication-*.json`. El modo observación no firma ni realiza POST. No publicar credenciales o semillas. Si falla antes de enviar, inspeccionar evidencia antes de repetir.

## Resultado previsto

Depósito de referencia 49,383980 ADA; cambio 30,616020 ADA menos comisión. Si el tamaño reproduce 011A (11523 B), comisión 0,662393 ADA, cambio 29,953627 ADA. Es una predicción, no medición. Custodia contractual permanece 15 ADA, capital financiero cero. No se modifica Aiken ni Yaci.

## Verificaciones previas y limitaciones

Sintaxis Node comprobada; prueba aislada del auditor con fixture CBOR generado independientemente a partir del script real y una clave efímera exclusivamente de prueba. Rechazo de entrada incorrecta, testigos inesperados y firma alterada. No se ejecutó MeshJS/Blockfrost en el entorno de elaboración. La integración y disponibilidad efectiva de la referencia quedan pendientes de la ejecución del usuario. Lecturas instrumentadas REST y de alto nivel no representan todas las solicitudes internas del SDK. Sin pruebas de carga, SQL ni finalidad de cadena.
