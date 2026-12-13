/** Presentation only: evidence stays available to generation and verification.
 * Never strip brackets from code, math, document references or ordinary links.
 */
export function cleanAnswerCitations(text: string, sourceCount: number): string {
  if (!sourceCount) return text;
  const known = (n: string) => Number(n) > 0 && Number(n) <= sourceCount;
  const protectedSpans = /(`{3,}[\s\S]*?(?:`{3,}|$)|`[^`\n]*(?:`|$)|\\\[[\s\S]*?(?:\\\]|$)|\\\([\s\S]*?(?:\\\)|$))/g;
  return text.split(protectedSpans).map((part, i) => i % 2 ? part : part
    .replace(/\[\[(\d{1,3})\]\]\(https?:\/\/[^\s)]+\)/g, (all, n: string) => known(n) ? '' : all)
    .replace(/\[(\d{1,3})\]\(https?:\/\/[^\s)]+\)/g, (all, n: string) => known(n) ? '' : all)
    .replace(/\[(\d{1,3})\](?!\()/g, (all, n: string, offset: number, prose: string) => {
      // Indexing and numeric list literals are not citations.
      const before = prose.charAt(offset - 1);
      if (/\w/.test(before) || before === '[' || before === ']' || /^\s*[,=]/.test(prose.slice(offset + all.length))) return all;
      return known(n) ? '' : all;
    })
    .replace(/([^\S\n]){2,}/g, ' ')
    .replace(/ +([.,;!?])/g, '$1')).join('');
}

/** Hold a bounded tail to keep citation tokens split across deltas invisible. */
export function createAnswerFormatter(sourceCount: number) {
  let raw = '', emitted = 0;
  return {
    push(text: string) {
      raw += text;
      const clean = cleanAnswerCitations(raw, sourceCount);
      const end = sourceCount ? Math.max(emitted, clean.lastIndexOf(' ', Math.max(0, clean.length - 48))) : clean.length;
      const out = clean.slice(emitted, end);
      emitted = end;
      return out;
    },
    flush() {
      const out = cleanAnswerCitations(raw, sourceCount).slice(emitted);
      raw = ''; emitted = 0;
      return out;
    },
  };
}