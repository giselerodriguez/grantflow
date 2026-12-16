// Compatibilidad histórica Cardano (FIX-003B). Una única implementación pura.
export {
 MAX_U64, MAX_RATE, MAX_QUANTA, deriveRate, recognize, budgetCapacity, budgetRemainder, residualBudget, addQuanta, debitBudget,
 fullRequiredSettlementUnits as fullRequiredLovelace
} from '../economic-contracts/dual-arithmetic.mjs';
