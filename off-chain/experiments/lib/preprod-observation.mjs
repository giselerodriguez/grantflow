import { setTimeout as delay } from 'node:timers/promises';

const POLL_INTERVAL_MS = 5_000;

// Observa un hash existente. Nunca firma ni envía una transacción.
// Mantiene el primer intento incondicional y la ventana blanda original:
// se consulta el plazo después de esperar, no se interrumpe una lectura en curso.
export async function pollObservation({
    attempt,
    readTransaction,
    hasTimeRemaining,
    timeoutMessage,
    onTransaction,
    wait = delay,
}) {
    do {
        attempt.polls++;
        const transaction = await readTransaction();

        if (transaction && (await onTransaction(transaction)) === true) {
            return;
        }

        await wait(POLL_INTERVAL_MS);
    } while (hasTimeRemaining());

    throw new Error(timeoutMessage);
}
