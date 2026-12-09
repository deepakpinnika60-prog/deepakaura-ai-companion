/** Merge an asynchronous cloud read without losing edits/recordings made while it was loading. */
export function mergeMeetingLoad<T extends { id: string; ts: number }>(initial: T[], current: T[], cloud: T[], removed: ReadonlySet<string>): T[] {
  const baseline = new Map(initial.map(row => [row.id, JSON.stringify(row)]));
  const changed = current.filter(row => baseline.get(row.id) !== JSON.stringify(row));
  const merged = new Map<string, T>();
  for (const row of [...current, ...cloud, ...changed]) {
    if (!row || typeof row.id !== "string" || !Number.isFinite(row.ts) || removed.has(row.id)) continue;
    merged.set(row.id, row);
  }
  return [...merged.values()].sort((a,b) => b.ts - a.ts);
}