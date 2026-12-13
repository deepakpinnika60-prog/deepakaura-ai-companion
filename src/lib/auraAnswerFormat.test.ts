import { describe, expect, it } from 'vitest';
import { cleanAnswerCitations, createAnswerFormatter } from './auraAnswerFormat';

describe('clean grounded conversation', () => {
  it('removes known web markers and links, not document references or unknown numbers', () => {
    expect(cleanAnswerCitations('A fact [1]. Another [2]. [Policy.pdf §12] [99]', 2)).toBe('A fact. Another. [Policy.pdf §12] [99]');
    expect(cleanAnswerCitations('A fact [[1]](https://example.org). [2](https://example.org)', 2)).toBe('A fact. ');
    expect(cleanAnswerCitations('An ordinary [link](https://example.org)', 2)).toBe('An ordinary [link](https://example.org)');
  });
  it.each(['```js\nconst x = [1]; values[2];\n```', '`values[1]`', '\\[x = [1]\\]', '\\(x=[1]\\)', 'values[1]', '[1, 2]', '```py\nx = [1]'])('preserves executable and mathematical notation: %s', text => {
    expect(cleanAnswerCitations(text, 2)).toBe(text);
  });
  it('does not change ungrounded responses', () => expect(cleanAnswerCitations('A fact [1].', 0)).toBe('A fact [1].'));
  it('produces identical output for every chunk boundary', () => {
    const text = 'A grounded statement [1]. Another fact [2].\n```js\nconst items = [1];\n```\nThe ending is grounded [1].';
    for (let cut=1; cut<text.length; cut++) {
      const formatter=createAnswerFormatter(2);
      expect(formatter.push(text.slice(0,cut))+formatter.push(text.slice(cut))+formatter.flush()).toBe(cleanAnswerCitations(text,2));
    }
  });
});
