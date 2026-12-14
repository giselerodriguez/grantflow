// Ayudas de presentación. No calculan elegibilidad, autorización ni asignaciones.
import type { Obj } from './contracts.ts';
import { formatAmount } from './contracts.ts';
import { MAX_DRAFT_QUANTITY, childRecord, rowList } from './draft-form.ts';
import type { DraftIssue } from './draft-form.ts';

export type ReferenceKind = 'needs' | 'agreements' | 'categories';
export type DraftReferences = Record<ReferenceKind, string[]>;
export function referenceChoices(draft: Obj): DraftReferences {
  const collect = (rows: unknown[], key: string): string[] => {
    const ids = rows.map(row => childRecord(row)[key]);
    return [...new Set(ids.filter((id): id is string =>
      typeof id === 'string' && id.length > 0 && id.length <= 128 && !/[^A-Za-z0-9._:-]/.test(id)))];
  };
  return {
    needs: collect(rowList(draft.needs), 'needId'),
    agreements: collect(rowList(draft.agreements), 'agreementId'),
    categories: collect(rowList(draft.needs), 'categoryId'),
  };
}

// Solo existencia de referencias. Categorías adicionales son válidas.
export function firstReferenceIssue(draft: Obj, refs = referenceChoices(draft)): DraftIssue | null {
  const needs = new Set(refs.needs), agreements = new Set(refs.agreements);
  const rows = rowList(draft.agreements);
  for (let i = 0; i < rows.length; i++) {
    const limits = rowList(childRecord(rows[i]).needs);
    for (let j = 0; j < limits.length; j++) {
      if (!needs.has(String(childRecord(limits[j]).needId))) return {
        path: `$.agreements[${i}].needs[${j}].needId`,
        message: 'Elegí una necesidad declarada en el paso Necesidades. La referencia actual no existe.',
      };
    }
  }
  const policies = rowList(draft.revisionPolicies);
  for (let i = 0; i < policies.length; i++) {
    if (!agreements.has(String(childRecord(policies[i]).agreementId))) return {
      path: `$.revisionPolicies[${i}].agreementId`,
      message: 'Elegí un acuerdo declarado en el paso Acuerdos. La referencia actual no existe.',
    };
  }
  return null;
}

export function pesosEnabled(denomination: Obj): boolean {
  return denomination.currencyId === 'ARS' && denomination.unitId === 'ARS-centavo';
}

// Sin separadores de miles, exponentes, signos, redondeo ni Number.
export function pesosToCentavos(raw: string): string | null {
  if (raw.length > 81 || /[^0-9,.]/.test(raw) || !/^(0|[1-9][0-9]*)(?:[,.][0-9]{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ''] = raw.split(/[,.]/);
  const value = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return value <= MAX_DRAFT_QUANTITY ? value.toString() : null;
}

export function centavosToPesos(raw: string): string | null {
  if (!raw || raw.length > 78 || /[^0-9]/.test(raw) || (raw.length > 1 && raw[0] === '0')) return null;
  const value = BigInt(raw);
  if (value > MAX_DRAFT_QUANTITY) return null;
  return `${value / 100n},${String(value % 100n).padStart(2, '0')}`;
}

export function displayDraftAmount(raw: string, denomination: Obj): string {
  if (pesosEnabled(denomination)) return formatAmount({ $bigint: raw }, 'ARS-centavo');
  return `${BigInt(raw).toLocaleString('es-AR')} ${String(denomination.unitId)}`;
}
