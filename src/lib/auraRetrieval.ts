/** Corpus-relative BM25 + rank fusion + diversity. Scores are ranks, never truth probabilities. */
export function retrievalTokens(text: string): string[] {
  return text.normalize("NFKC").toLocaleLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];
}

export function bm25Scores(query: string, documents: string[]): number[] {
  const terms = [...new Set(retrievalTokens(query))];
  const tokens = documents.map(retrievalTokens);
  const average = tokens.reduce((sum, row) => sum + row.length, 0) / (tokens.length || 1);
  const frequencies = tokens.map(row => {
    const counts = new Map<string, number>();
    for (const term of row) counts.set(term, (counts.get(term) ?? 0) + 1);
    return counts;
  });
  const df = new Map(terms.map(term => [term, frequencies.filter(row => row.has(term)).length]));
  return frequencies.map((row, index) => terms.reduce((sum, term) => {
    const frequency = row.get(term) ?? 0;
    if (!frequency || !average) return sum;
    const idf = Math.log(1 + (documents.length - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5));
    return sum + idf * frequency * 2.2 / (frequency + 1.2 * (0.25 + 0.75 * (tokens[index]?.length ?? 0) / average));
  }, 0));
}

export function reciprocalRankFusion<T>(lists: T[][], key: (row: T) => string, limit: number): T[] {
  if (!Number.isInteger(limit) || limit <= 0) return [];
  const scores = new Map<string, { row: T; score: number; order: number }>();
  for (const list of lists) {
    const seen = new Set<string>();
    let rank = 0;
    for (const row of list) {
      const id = key(row);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const score = 1 / (60 + ++rank);
      const current = scores.get(id);
      if (current) current.score += score;
      else scores.set(id, { row, score, order: scores.size });
    }
  }
  return [...scores.values()].sort((a, b) => b.score - a.score || a.order - b.order).slice(0, limit).map(row => row.row);
}

type Source = { title: string; url: string; snippet: string };
function canonicalUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    url.searchParams.sort();
    return url.href.replace(/\/$/, "");
  } catch { return null; }
}

/** Provider order carries semantic relevance; BM25 preserves rare IDs and complete Unicode words. */
export function rankEvidenceSources<T extends Source>(sources: T[], query: string, limit = 8): T[] {
  const seen = new Set<string>();
  const valid = sources.filter(source => {
    if (!source || typeof source.title !== "string" || typeof source.snippet !== "string" || typeof source.url !== "string") return false;
    const url = canonicalUrl(source.url);
    if (!url || seen.has(url) || !`${source.title} ${source.snippet}`.trim()) return false;
    seen.add(url); return true;
  });
  const scores = bm25Scores(query, valid.map(source => `${source.title}\n${source.title}\n${source.snippet}`));
  const primary = (source: T) => /(?:^|\.)(?:gov|edu)(?:\.[a-z]{2})?$/.test(new URL(source.url).hostname) ? 1 : 0;
  const lexical = valid.map((source, index) => ({ source, score: scores[index] ?? 0, index }))
    .filter(row => row.score > 0).sort((a, b) => b.score - a.score || primary(b.source) - primary(a.source) || a.index - b.index).map(row => row.source);
  const fused = reciprocalRankFusion([lexical, valid], source => canonicalUrl(source.url) ?? source.url, valid.length);
  const relevance = new Map(fused.map((source, index) => [source, 1 / (index + 1)]));
  const selected: T[] = [];
  const sets = new Map(valid.map(source => [source, new Set(retrievalTokens(`${source.title} ${source.snippet}`))]));
  while (fused.length && selected.length < limit) {
    let best = 0, bestScore = -Infinity;
    fused.forEach((source, index) => {
      const words = sets.get(source) ?? new Set<string>();
      const redundancy = selected.reduce((max, prior) => {
        const other = sets.get(prior) ?? new Set<string>();
        const intersection = [...words].filter(word => other.has(word)).length;
        const union = words.size + other.size - intersection;
        return Math.max(max, union ? intersection / union : 0);
      }, 0);
      const sameHost = selected.some(prior => new URL(prior.url).hostname === new URL(source.url).hostname);
      // MMR-inspired reranking: keep relevance dominant, gently prefer independent nonduplicate evidence.
      const score = 0.8 * (relevance.get(source) ?? 0) - 0.15 * redundancy - (sameHost ? 0.05 : 0);
      if (score > bestScore) { bestScore = score; best = index; }
    });
    const [source] = fused.splice(best, 1);
    if (source) selected.push(source);
  }
  return selected;
}

/** Gemini's shortened embeddings require unit normalization before cosine retrieval. */
export function normalizeEmbedding(raw: unknown, dimensions: number): number[] {
  if (!Array.isArray(raw) || raw.length !== dimensions || raw.some(value => typeof value !== "number" || !Number.isFinite(value))) throw new Error("Invalid embedding vector");
  const vector = raw as number[];
  const norm = Math.hypot(...vector);
  if (!Number.isFinite(norm) || norm === 0) throw new Error("Invalid embedding vector norm");
  return vector.map(value => value / norm);
}