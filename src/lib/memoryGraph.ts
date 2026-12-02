import { parseMemory, selectMemories } from "./memoryEngine";

export type MemoryEdge = { subject: string; relation: string; object: string; evidence: string };
export function memoryGraph(memories: string[]): MemoryEdge[] {
  return memories.flatMap(evidence => {
    const parsed = parseMemory(evidence);
    const match = parsed.text.match(/^\[relation:\s*([^|\]]+)\|\s*([^|\]]+)\|\s*([^\]]+)\]\s*/i);
    if (!match?.[1] || !match[2] || !match[3]) return [];
    return [{ subject: match[1].trim(), relation: match[2].trim(), object: match[3].trim(), evidence }];
  });
}

/** One-hop graph recall uses only explicitly saved relationships, not guesses. */
export function recallMemoryGraph(memories: string[], query: string, limit = 24): string[] {
  memories = memories.filter(safeMemory);
  const edges = memoryGraph(memories);
  const normalized = query.toLowerCase();
  const seeds = edges.filter(e => normalized.includes(e.subject.toLowerCase()) || normalized.includes(e.object.toLowerCase()));
  const entities = new Set(seeds.flatMap(e => [e.subject.toLowerCase(), e.object.toLowerCase()]));
  const neighbours = edges.filter(e => entities.has(e.subject.toLowerCase()) || entities.has(e.object.toLowerCase()));
  return [...new Set([...seeds.map(e => e.evidence), ...neighbours.map(e => e.evidence), ...selectMemories(memories, query, limit)])].slice(0, limit);
}

export function safeMemory(text: string): boolean {
  return text.length <= 400 && !/\b(password|otp|api.?key|access.?token|secret|credit.?card)\b|sk-[\w-]{10,}/i.test(text);
}