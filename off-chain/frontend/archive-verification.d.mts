export type HistoryEntry = {index: number; kind: string; at: {$bigint: string}; head: string; snapshotId: string; operation: Record<string, unknown>};
export type History = {entries: HistoryEntry[]; digest: string; archive: string};
type Observed = {
  info: {id: string; label: string; root: string; head: string; operationCount: number; parent: {id: string; head: string; operationCount: number} | null};
  viewDigest?: string; profile: string; projectId: string; unitId: string; snapshotId: string;
  context: {scenarioId: string; at: {$bigint: string}};
};
export function observedProjectDigest(project: unknown): Promise<string>;
export function canonicalWire(value: unknown): string;
export function verifyArchive(archive: string, digest: string, source: Observed): Promise<History>;
