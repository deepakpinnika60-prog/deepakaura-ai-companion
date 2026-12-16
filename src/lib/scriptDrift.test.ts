import { describe, expect, it } from "vitest";
import { createScriptGuard, driftAllowance, hasScriptDrift, stripScriptDrift } from "./scriptDrift";

const none = (turn: string, context: string[] = []) => driftAllowance({ userTurns: [turn], context });
const clean = (turn: string, reply: string) => stripScriptDrift(reply, none(turn));

describe("stray foreign-script words are removed from answers that never called for them", () => {
  it.each([
    ["వర్షం ఎలా కురుస్తుంది?", "నీరు ఆవిరై 然后 మేఘాలుగా మారుతుంది.", "నీరు ఆవిరై మేఘాలుగా మారుతుంది."],
    ["python ante enti", "Python oka 编程 language, chala easy.", "Python oka language, chala easy."],
    ["Why is the sky blue?", "Air scatters blue light более strongly.", "Air scatters blue light strongly."],
    ["मौसम कैसा है?", "आज मौसम 좋아요 अच्छा है।", "आज मौसम अच्छा है।"],
    ["exam tips ivvu", "Roju revise chey ครับ.", "Roju revise chey."],
    ["How do plants grow?", "Plants need water と sunlight.", "Plants need water sunlight."],
  ])("%s", (turn, reply, expected) => {
    expect(clean(turn, reply)).toBe(expected);
  });

  it("turns full-width punctuation into ordinary punctuation instead of gluing words together", () => {
    expect(clean("ఇది మంచిదా?", "ఇది బాగుంది，కానీ ఖరీదైనది。")).toBe("ఇది బాగుంది, కానీ ఖరీదైనది. ");
  });

  it("gives the same result however the stream is split", () => {
    const reply = "మొదట నీరు ఆవిరవుతుంది，తరువాత 冷却 అవుతుంది. `const 名 = 1` మారదు.";
    const whole = clean("వర్షం ఎలా?", reply);
    for (const size of [1, 2, 3, 7]) {
      const guard = createScriptGuard(none("వర్షం ఎలా?"));
      let out = "";
      for (let i = 0; i < reply.length; i += size) out += guard.push(reply.slice(i, i + size));
      expect(out).toBe(whole);
    }
    expect(whole).toContain("`const 名 = 1`");
    expect(whole).not.toContain("冷却");
  });
});

describe("legitimate foreign-script text is preserved", () => {
  it.each([
    ["Tell me about sushi", "Sushi (寿司) is vinegared rice with toppings."],
    ["Who founded Toyota?", 'Kiichiro Toyoda, whose name is written "豊田 喜一郎".'],
    ["Write a hello world", "```js\nconsole.log('你好');\n```"],
    ["What does 你好 mean?", "你好 means hello."],
    ["How do I say thank you in Japanese?", "Thank you is ありがとう in Japanese."],
    ["Translate good morning to Russian", "Доброе утро."],
    ["Korean lo hello ela cheptaru?", "Korean lo 안녕하세요 antaru."],
    ["రష్యన్ లో నీరు అంటే ఏమిటి?", "రష్యన్‌లో నీరు అంటే вода."],
    ["What is the native name of Bangkok?", "Its native name is กรุงเทพมหานคร."],
    ["Привет, как дела?", "Привет! Всё хорошо."],
  ])("%s", (turn, reply) => {
    expect(clean(turn, reply)).toBe(reply);
    expect(hasScriptDrift(reply, none(turn))).toBe(false);
  });

  it("keeps a script that appears in supplied context, and Telugu/Hindi/emoji/maths always", () => {
    expect(stripScriptDrift("The sign reads 出口.", none("What does the sign say?", ["Photo text: 出口"]))).toBe("The sign reads 出口.");
    const mixed = "తెలుగు, हिंदी, தமிழ், café, 😀, x² + y² ≥ 2xy → ok";
    expect(clean("hi", mixed)).toBe(mixed);
  });

  it("leaves an answer written mostly in another script whole rather than shredding it", () => {
    const reply = "这是一个完整的中文回答，包含很多汉字，用来说明整段文字不是偶然混入的内容。";
    expect(clean("hello", reply)).toBe(reply);
  });

  it("programming questions do not open every script just by naming a programming language", () => {
    expect(clean("which programming language is best for web?", "JavaScript is 最 common.")).toBe("JavaScript is common.");
  });
});

describe("a reply that opens in another script is held, never half-shown", () => {
  const none = new Set<never>();
  const run = (parts: string[]) => {
    const g = createScriptGuard(none);
    return parts.map((p) => g.push(p)).join("") + g.flush();
  };
  it("shows a reply written wholly in that script complete, from its first character", () => {
    const zh = "今天的天气非常好，我们一起去公园散步吧。然后去吃午饭，下午再去看电影，晚上回家休息。";
    expect(run([zh])).toBe(zh);
    expect(run(Array.from(zh))).toBe(zh);
    expect(run(["你好，世界"])).toBe("你好，世界");
  });
  it("still removes a stray opening word when the rest is ordinary text", () => {
    const parts = ["当然 ", "Hyderabad is the capital ", "of Telangana."];
    expect(run(parts)).toBe("Hyderabad is the capital of Telangana.");
    expect(run(Array.from(parts.join("")))).toBe("Hyderabad is the capital of Telangana.");
  });
});
