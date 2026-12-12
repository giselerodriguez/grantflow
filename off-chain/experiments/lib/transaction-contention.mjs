// Huella física de dos candidatos sobre una misma red y versión del ledger.
// No determina autorización, validez del candidato ni identidad económica.
const roles = ['spending', 'references', 'collateral'];

function referenceKey(reference) {
  if (!reference || typeof reference.txHash !== 'string' ||
      !/^[0-9a-f]{64}$/i.test(reference.txHash) ||
      !Number.isSafeInteger(reference.outputIndex) || reference.outputIndex < 0) {
    throw new TypeError('Referencia física inválida');
  }
  return `${reference.txHash.toLowerCase()}#${reference.outputIndex}`;
}

function indexFootprint(footprint) {
  const index = new Map();
  for (const role of roles) {
    if (!Array.isArray(footprint?.[role])) {
      throw new TypeError(`Falta el conjunto ${role}`);
    }
    for (const reference of footprint[role]) {
      const key = referenceKey(reference);
      if (!index.has(key)) index.set(key, new Set());
      const assigned = index.get(key);
      if (assigned.has(role)) {
        throw new TypeError(`Referencia duplicada en ${role}: ${key}`);
      }
      assigned.add(role);
    }
  }
  if (footprint.spending.length === 0) {
    throw new TypeError('El candidato debe declarar entradas de gasto');
  }
  return index;
}

// Un gasto exitoso elimina la versión del UTxO. El colateral sólo se
// consume en la rama de fallo de fase 2 incluida en el ledger.
// Los resultados indican impedimentos por referencia obsoleta, no que
// un orden sin impedimentos vaya a ser aceptado por el ledger.
export function analyzeInputContention(first, second) {
  const firstIndex = indexFootprint(first);
  const secondIndex = indexFootprint(second);
  const shared = [];
  const firstSuccessBlocksSecond = [];
  const secondSuccessBlocksFirst = [];
  const firstCollateralLossBlocksSecond = [];
  const secondCollateralLossBlocksFirst = [];

  for (const [key, firstRoles] of firstIndex) {
    const secondRoles = secondIndex.get(key);
    if (!secondRoles) continue;

    shared.push({
      reference: key,
      firstRoles: [...firstRoles],
      secondRoles: [...secondRoles],
    });
    if (firstRoles.has('spending')) firstSuccessBlocksSecond.push(key);
    if (secondRoles.has('spending')) secondSuccessBlocksFirst.push(key);
    if (firstRoles.has('collateral')) firstCollateralLossBlocksSecond.push(key);
    if (secondRoles.has('collateral')) secondCollateralLossBlocksFirst.push(key);
  }

  return {
    shared,
    firstSuccessBlocksSecond,
    secondSuccessBlocksFirst,
    firstCollateralLossBlocksSecond,
    secondCollateralLossBlocksFirst,
  };
}
