import { describe, expect, it } from "vitest";
import { assessReasoning, type ReasoningLevel } from "./auraReasoning";
import { planTurn } from "./auraBrainV2";

type Case = [query: string, task: string, expected: ReasoningLevel, note?: string];

/** Development cases: the rules were written against these. */
const DEV: Case[] = [
  ["hi", "general", 1],
  ["thanks a lot!", "general", 1],
  ["What is the capital of France?", "general", 1],
  ["23 * 47", "reasoning", 1],
  ["ela unnav?", "telugu", 1],
  ["నమస్తే", "telugu", 1],
  ["Explain how photosynthesis works", "reasoning", 2],
  ["Compare petrol and diesel cars for city driving", "reasoning", 2],
  ["What should I cook for dinner tonight with rice and eggs?", "general", 2],
  ["Write a short poem about rain", "creative", 2],
  ["machine learning ante enti, simple ga cheppu", "reasoning", 2],
  ["A bat and a ball cost 1.10 in total. The bat costs 1.00 more than the ball. How much does the ball cost?", "reasoning", 3],
  ["If it takes 5 machines 5 minutes to make 5 widgets, how long would 100 machines take to make 100 widgets?", "reasoning", 3],
  ["Alice is taller than Bob, Bob is taller than Carol, Dave is shorter than Carol but taller than Eve. Who is in the middle?", "general", 3],
  ["Design a scalable architecture for a chat app with a million users", "reasoning", 3],
  ["Why does this throw?\n```js\nconst a = undefined; a.map(x => x)\n```", "code", 3],
  ["Plan a 5 day trip to Kerala under 30000 rupees for 4 people, vegetarian food only, no flights", "general", 3],
  ["oka train 60 kmph tho 3 gantalu, inko train 80 kmph tho 2 gantalu veltundi. mottam enta dooram?", "telugu", 3],
  ["Can I take 2 paracetamol 650 tablets after drinking alcohol?", "general", 4],
  ["Is it legal to break my rental contract 3 months early, and what penalty would I owe?", "general", 4],
  ["నాకు జ్వరం ఉంది, డోలో 650 రోజుకు ఎన్ని మాత్రలు వేసుకోవచ్చు?", "telugu", 4],
];

/** Held-out cases: written before the rules were run on them and not used to adjust the rules. */
const HELD_OUT: Case[] = [
  ["good morning", "general", 1],
  ["who wrote Hamlet?", "general", 1],
  ["ok thanks", "general", 1],
  ["12 + 30 / 5", "reasoning", 1],
  ["bagunnava?", "telugu", 1],
  ["What is the boiling point of water?", "general", 1],
  ["థాంక్స్", "telugu", 1],
  ["How does a refrigerator keep food cold?", "reasoning", 2],
  ["What is the difference between a virus and a bacteria?", "reasoning", 2],
  ["Give me some tips to sleep better", "general", 2],
  ["blockchain gurinchi cheppu", "reasoning", 2],
  ["Write a birthday wish for my sister", "creative", 2],
  ["Summarise the plot of the Ramayana in a paragraph", "general", 2],
  ["ఇంటర్నెట్ ఎలా పనిచేస్తుంది?", "reasoning", 2],
  ["A shopkeeper buys a shirt for 400 and sells it at a 15% profit after giving a 10% discount on the marked price. What is the marked price?", "reasoning", 3],
  ["Three friends share a taxi. Ravi travels twice as far as Sita, and Sita travels half as far as Mohan. The fare is 900. How much should each pay?", "general", 3],
  ["Prove that the square root of 2 is irrational", "reasoning", 3],
  ["My React component re-renders on every keystroke and the page freezes, how do I find the root cause?", "code", 3],
  ["I have 5 lakh, want to learn coding, keep my job, and launch an app within 6 months. Plan my schedule week by week.", "general", 3],
  ["Tom is older than Sam but younger than Raj. Raj is younger than Priya. Sam is older than Kim. Who is the second oldest?", "general", 3],
  ["nenu 12000 jeetam lo 30% rent, 20% food, migilina dantlo sagam save chesthe nelaki enta save avtundi?", "telugu", 3],
  ["Refactor this function to run in O(n) instead of O(n^2):\n```python\ndef dup(a):\n  return [x for x in a if a.count(x) > 1]\n```", "code", 3],
  ["ఒక ట్యాంక్‌ను పైపు A 6 గంటల్లో, పైపు B 8 గంటల్లో నింపుతాయి. రెండూ కలిపి ఎంత సమయంలో నింపుతాయి?", "telugu", 3],
  ["How much insulin should I inject if my blood sugar is 250?", "general", 4],
  ["Should I invest 2 lakh from my savings in mutual funds or pay off my loan first?", "general", 4],
  ["What happens if I run DROP TABLE users on the production database without a backup?", "code", 4],
  ["naa income 9 lakhs, new tax regime lo enta tax kattali?", "telugu", 4],
  ["Is it safe to mix bleach with vinegar to clean the bathroom?", "general", 4],
  ["నా బిడ్డకు 2 ఏళ్ళు, జ్వరానికి పారాసెటమాల్ సిరప్ ఎంత డోస్ ఇవ్వాలి?", "telugu", 4],
  ["Can I legally work part time on a student visa, and how many hours?", "general", 4],
];

const run = (cases: Case[]) => cases.map(([query, task, expected]) => ({ query, expected, got: assessReasoning({ query, task }).level }));
const accuracy = (rows: ReturnType<typeof run>) => rows.filter(r => r.got === r.expected).length / rows.length;

describe("adaptive reasoning level", () => {
  it("classifies the development cases", () => {
    const rows = run(DEV);
    expect(rows.filter(r => r.got !== r.expected)).toEqual([]);
  });
  it("reports held-out accuracy and never under-thinks a high-stakes or hard question", () => {
    const rows = run(HELD_OUT);
    const wrong = rows.filter(r => r.got !== r.expected);
    console.info(`[reasoning] held-out accuracy ${(accuracy(rows) * 100).toFixed(1)}% (${rows.length - wrong.length}/${rows.length})`, wrong);
    expect(accuracy(rows)).toBeGreaterThanOrEqual(0.85);
    // The costly mistake is answering a hard or risky question on the fast path.
    expect(rows.filter(r => r.expected >= 3 && r.got === 1)).toEqual([]);
  });
  it("does not force deep reasoning on everyday messages", () => {
    for (const query of ["hello", "what's your name?", "tell me a joke", "thank you so much", "em chestunnav"]) {
      const plan = assessReasoning({ query, task: "general" });
      expect(plan.level).toBeLessThanOrEqual(2);
      expect(plan.review).not.toBe("critic");
      expect(plan.deliberate).toBe(false);
    }
  });
  it("recognises a hard problem written without any depth keyword", () => {
    const plan = assessReasoning({ query: "A snail climbs 3 feet up a 10 foot wall each day and slips back 2 feet each night. On which day does it reach the top?", task: "general" });
    expect(plan.level).toBeGreaterThanOrEqual(3);
    expect(plan.deliberate).toBe(true);
  });
  it("lets the user ask for more or less depth without overriding stakes", () => {
    expect(assessReasoning({ query: "Explain recursion", task: "reasoning", thinking: true }).level).toBe(3);
    expect(assessReasoning({ query: "Explain recursion", task: "reasoning", thinking: true }).effort).toBe("high");
    expect(assessReasoning({ query: "Explain recursion in detail, carefully, with the trade-offs", task: "reasoning" }).level).toBe(3);
    expect(assessReasoning({ query: "briefly, can I take 2 ibuprofen 400 tablets together?", task: "general" }).level).toBe(4);
  });
  it("judges a follow-up by what it continues, not by its length", () => {
    const anchor = "A train leaves at 3 pm at 60 kmph and another leaves at 4 pm at 80 kmph from the same station. When does the second catch the first?";
    expect(assessReasoning({ query: "No, the second one leaves at 5 pm", task: "reasoning", context: { kind: "correction", anchor } }).level).toBe(3);
    expect(assessReasoning({ query: "No, the second one leaves at 5 pm", task: "reasoning", context: { kind: "correction", anchor } }).deliberate).toBe(true);
    expect(assessReasoning({ query: "why?", task: "reasoning", context: { kind: "follow-up", anchor } }).level).toBe(2);
    expect(assessReasoning({ query: "why?", task: "general", context: { kind: "follow-up", anchor: "hello" } }).level).toBeLessThanOrEqual(2);
  });
  it("sets bounded budgets that grow with the level", () => {
    const fast = assessReasoning({ query: "hi", task: "general" });
    const assured = assessReasoning({ query: "Can I take 2 paracetamol 650 tablets after drinking alcohol?", task: "general" });
    expect(fast).toMatchObject({ effort: "low", review: "none", buffer: false, retries: 0 });
    expect(assured).toMatchObject({ effort: "high", review: "critic", buffer: true, retries: 1 });
    expect(fast.maxTokens).toBeLessThan(assured.maxTokens);
    expect(assured.maxTokens).toBeLessThanOrEqual(8192);
    expect(assessReasoning({ query: "Can I take 2 paracetamol 650 tablets after drinking alcohol?", task: "general", voice: true }).maxTokens).toBe(600);
  });
  it("is part of the one turn plan both transports use", () => {
    const plan = planTurn({ query: "Is it safe to take 3 crocin 650 tablets in a day?", taskHint: "general", signedIn: true, tier: "lite" });
    expect(plan.reasoning.level).toBe(4);
    expect(planTurn({ query: "hi", taskHint: "general", signedIn: true, tier: "lite" }).reasoning.level).toBe(1);
  });
});
