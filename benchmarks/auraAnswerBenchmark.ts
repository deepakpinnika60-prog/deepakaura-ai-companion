// Offline-only evaluator. No provider, vault, network or private-data imports.
import { readFileSync } from "node:fs";
import { z } from "zod";
import { buildAnswerCases, runAnswerBenchmark } from "../src/lib/answerBenchmark/answerBenchmark";

const cases = buildAnswerCases();
if (process.argv.includes("--manifest")) {
  for (const { reference: _reference, ...c } of cases) console.log(JSON.stringify(c));
} else {
  const path = process.argv.find((a) => a.startsWith("--answers="))?.slice(10);
  if (!path)
    throw new Error(
      "Use --manifest or --answers=/path/to/answers.jsonl. This script never calls providers.",
    );
  const schema = z.object({ id: z.string(), reply: z.string() });
  const answers = new Map<string, string>();
  const ids = new Set(cases.map((c) => c.id));
  for (const line of readFileSync(path, "utf8")
    .split("\n")
    .filter((s) => s.trim())) {
    const row = schema.parse(JSON.parse(line));
    if (!ids.has(row.id) || answers.has(row.id)) throw new Error("Unknown or duplicated case ID.");
    answers.set(row.id, row.reply);
  }
  const report = await runAnswerBenchmark(async (c) => {
    const reply = answers.get(c.id);
    if (reply === undefined) throw new Error("Answer not supplied.");
    return reply;
  }, cases);
  console.log(
    JSON.stringify(
      {
        scope:
          "Offline exact/format checks and semantic proxies; check passes are not human-reviewed quality. Template variants are correlated. No blended percentage.",
        supplied: answers.size,
        total: cases.length,
        ...report,
      },
      null,
      2,
    ),
  );
}
