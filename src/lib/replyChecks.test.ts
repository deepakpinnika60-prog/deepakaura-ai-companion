import { describe, expect, it } from "vitest";
import { echoesQuestion, executionClaims, insufficientDraft, languageIsNegotiated, languageIssue, missingPythonImports, percentOfIssues, repeatsPrevious, unlinkUrls, unsupportedUrls } from "./replyChecks";
import { languageGated } from "./streamLanguageGate";
import { checkMath } from "./chatQuality";

const TELUGU = "Telugu (Telugu script)";
const TANGLISH = "Telugu/Tanglish (match the user's Tanglish mix)";
const teluguProse = "కృత్రిమ మేధ అంటే యంత్రాలు మనుషుల్లా ఆలోచించి నేర్చుకునే సామర్థ్యం. ఇది డేటా నుంచి నమూనాలను గుర్తించి నిర్ణయాలు తీసుకుంటుంది.";
const englishProse = "Artificial intelligence is the ability of machines to learn from data, recognise patterns and make decisions the way people do.";
const tanglishProse = "Artificial intelligence ante machines manushula laga alochinchi nerchukune samarthyam. Idi data nundi patterns ni gurtinchi decisions teesukuntundi.";

describe("reply language check", () => {
  it("flags an English reply in a Telugu-script conversation and a Telugu-script reply in a Tanglish one", () => {
    expect(languageIssue(TELUGU, englishProse)).toMatch(/Telugu script/);
    expect(languageIssue(TANGLISH, teluguProse)).toMatch(/Tanglish/);
    expect(languageIssue("Hindi", englishProse)).toMatch(/Hindi/);
    expect(languageIssue("English", teluguProse)).toMatch(/English/);
  });
  it("accepts the right language, code-mixed technical Telugu and replies too short to judge", () => {
    expect(languageIssue(TELUGU, teluguProse)).toBeNull();
    expect(languageIssue(TANGLISH, tanglishProse)).toBeNull();
    expect(languageIssue(TELUGU, "React లో useState అనేది component state ని manage చేయడానికి వాడే hook. దీన్ని function component లోపల call చేయాలి, అప్పుడు re-render అవుతుంది.")).toBeNull();
    expect(languageIssue(TELUGU, "Paris.")).toBeNull();
    expect(languageIssue("the same language the user wrote in (English if English)", teluguProse)).toBeNull();
  });
  it("never judges code, links or an explicitly negotiated language", () => {
    expect(languageIssue(TELUGU, "```python\nprint('hello world, this is a long line of code to exceed the limit')\nfor i in range(10): print(i)\n```")).toBeNull();
    expect(languageIsNegotiated("దీన్ని ఇంగ్లీష్ లోకి అనువదించు")).toBe(true);
    expect(languageIsNegotiated("translate this to Hindi")).toBe(true);
    expect(languageIsNegotiated("ఆకాశం నీలంగా ఎందుకు ఉంటుంది?")).toBe(false);
  });
});

describe("conversation checks", () => {
  const previous = "The assistant should be fast, so cache the model responses on the client and reduce the size of the prompt that is sent with each request to the server.";
  it("detects a reply that repeats the corrected answer or only echoes the question", () => {
    expect(repeatsPrevious(previous.replace("fast", "quick"), previous)).toBe(true);
    expect(repeatsPrevious("For the backend, add a queue in front of the model workers, pool database connections and stream tokens instead of waiting for the full reply.", previous)).toBe(false);
    expect(echoesQuestion("What is the difference between TCP and UDP in networking?", "What is the difference between TCP and UDP in networking?")).toBe(true);
    expect(echoesQuestion("What is the difference between TCP and UDP in networking?", "TCP guarantees ordered delivery with acknowledgements; UDP sends datagrams without them, so it is faster but unreliable.")).toBe(false);
    expect(echoesQuestion("Why?", "Why?")).toBe(false);
  });
  it("detects claims that code was run", () => {
    expect(executionClaims("I ran this code and it printed 42.")).toBe(true);
    expect(executionClaims("Nenu run chesi chusanu, output correct ga vachindi.")).toBe(true);
    expect(executionClaims("Run this code to see 42 printed. I have not executed it.")).toBe(false);
    expect(executionClaims("```python\n# I ran this code\n```")).toBe(false);
  });
});

describe("source and code checks", () => {
  it("finds and removes only web addresses the evidence never contained", () => {
    const evidence = "[1] Budget 2026 (https://www.example.gov.in/budget)\nsnippet";
    const answer = "The rate is 5% ([official page](https://example.gov.in/budget/rates)). See also [a blog](https://made-up-site.com/post) and https://another-fake.org/x.";
    const invented = unsupportedUrls(answer, evidence);
    expect(invented).toEqual(["https://made-up-site.com/post", "https://another-fake.org/x"]);
    const cleaned = unlinkUrls(answer, invented);
    expect(cleaned).toContain("[official page](https://example.gov.in/budget/rates)");
    expect(cleaned).toContain("a blog");
    expect(cleaned).not.toMatch(/made-up-site|another-fake/);
  });
  it("keeps addresses inside code untouched", () => {
    expect(unsupportedUrls("```js\nfetch('https://api.unknown.dev/v1')\n```", "")).toEqual([]);
  });
  it("flags complete Python that uses a module it never imports, and nothing else", () => {
    expect(missingPythonImports("```python\nimport pandas as pd\n\ndef mean(xs):\n    return np.mean(xs)\n```")).toEqual(["Python code uses np. without importing it"]);
    expect(missingPythonImports("```python\nimport numpy as np\n\ndef mean(xs):\n    return np.mean(xs)\n```")).toEqual([]);
    expect(missingPythonImports("```python\ndf = pd.read_csv('a.csv')\n```")).toEqual([]);
    expect(missingPythonImports("```python\nimport re as rx\nos = Helper()\ndef f():\n    return os.run()\n```")).toEqual([]);
  });
});

describe("calculation checks", () => {
  it("verifies percent-of statements with rounding and currency", () => {
    expect(percentOfIssues("15% of 200 is 30.")).toEqual([]);
    expect(percentOfIssues("18% of ₹1,250 is ₹225.")).toEqual([]);
    expect(percentOfIssues("7.5% of 80 = 6.0")).toEqual([]);
    expect(percentOfIssues("33.3% of 100 is 33.3")).toEqual([]);
    expect(percentOfIssues("15% of 200 is 35.")).toEqual(["15% of 200 = 30, not 35"]);
    expect(percentOfIssues("12% of 950 is 104")).toHaveLength(1);
    expect(percentOfIssues("20% of 50 is 40% less than before")).toEqual([]);
  });
  it("keeps accepting fractions, rounding and equivalent forms in equations", () => {
    expect(checkMath("1/3 = 0.33, 15/60 = 25%, 1,200 × 3 = 3,600 and 2/4 = 1/2")).toEqual([]);
    expect(checkMath("12 × 12 = 142")).toHaveLength(1);
  });
  it("calls a fragment or a number-less reply to a quantity question insufficient", () => {
    expect(insufficientDraft("How long?", "It depends.", { quantitative: true })).toBe(true);
    expect(insufficientDraft("How long?", "It depends on several factors that you have not told me about yet.", { quantitative: true })).toBe(true);
    expect(insufficientDraft("How long?", "It takes 5 minutes, because each machine makes one widget in 5 minutes.", { quantitative: true })).toBe(false);
    expect(insufficientDraft("Explain", "A complete explanation of the idea in plain words.", { quantitative: false })).toBe(false);
  });
});

describe("live language gate", () => {
  const chunks = (text: string, size = 12) => async function* () { for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size); };
  const read = async (gen: AsyncGenerator<string>) => { const out: string[] = []; for await (const t of gen) out.push(t); return out; };

  it("passes a reply in the right language through unchanged and in order", async () => {
    const starts: (string | undefined)[] = [];
    const out = await read(languageGated((c) => { starts.push(c); return chunks(teluguProse + " " + teluguProse)(); }, TELUGU));
    expect(out.join("")).toBe(teluguProse + " " + teluguProse);
    expect(starts).toEqual([undefined]);
  });
  it("drops a wrong-language opening before it is shown and regenerates exactly once", async () => {
    const starts: (string | undefined)[] = [];
    let retried = 0;
    const out = await read(languageGated((c) => { starts.push(c); return chunks(c ? teluguProse : englishProse + " " + englishProse)(); }, TELUGU, { onRetry: () => retried++ }));
    expect(out.join("")).toBe(teluguProse);
    expect(starts).toHaveLength(2);
    expect(starts[1]).toContain("LANGUAGE CORRECTION");
    expect(retried).toBe(1);
  });
  it("does not loop when the second attempt is also wrong", async () => {
    let calls = 0;
    const out = await read(languageGated(() => { calls++; return chunks(englishProse + " " + englishProse)(); }, TELUGU));
    expect(calls).toBe(2);
    expect(out.join("")).toBe(englishProse + " " + englishProse);
  });
  it("never holds back or judges short replies and code-first replies", async () => {
    expect((await read(languageGated(chunks("Paris."), TELUGU))).join("")).toBe("Paris.");
    let calls = 0;
    const code = "```python\nprint('this is a fairly long line of python code that would exceed the opening hold window easily')\nprint('and another long line of code to be sure about it')\n```";
    expect((await read(languageGated(() => { calls++; return chunks(code)(); }, TELUGU))).join("")).toBe(code);
    expect(calls).toBe(1);
  });
  it("still shows held text when the provider fails mid-opening", async () => {
    const failing = async function* () { yield "Par"; throw new Error("provider died"); };
    const seen: string[] = [];
    await expect((async () => { for await (const t of languageGated(failing, TELUGU)) seen.push(t); })()).rejects.toThrow("provider died");
    expect(seen.join("")).toBe("Par");
  });
});
