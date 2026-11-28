import { z } from "zod";
import { publicApiPlugin } from "./publicApiPlugins";
import type { McpTool } from "./mcpClient.server";

const schemas = {
  convert_currency: z.object({ from: z.string().regex(/^[A-Z]{3}$/), to: z.string().regex(/^[A-Z]{3}$/), amount: z.number().finite().nonnegative() }).strict(),
  search_books: z.object({ query: z.string().trim().min(1).max(200), limit: z.number().int().min(1).max(10).default(5) }).strict(),
  define_word: z.object({ word: z.string().trim().regex(/^[a-zA-Z-]{1,60}$/) }).strict(),
};
const tools: Record<string, McpTool> = {
  frankfurter: { name: "convert_currency", title: "Convert currency", description: "Convert using latest available dated reference rates, not real-time trading prices. ISO currency codes such as USD, INR, EUR.", readOnly: true, inputSchema: z.toJSONSchema(schemas.convert_currency) },
  "open-library": { name: "search_books", title: "Search books", description: "Search books by title, author or subject; returns original source links.", readOnly: true, inputSchema: z.toJSONSchema(schemas.search_books) },
  "free-dictionary": { name: "define_word", title: "Define English word", description: "English dictionary definitions, pronunciation and attribution. One English word required.", readOnly: true, inputSchema: z.toJSONSchema(schemas.define_word) },
};

export function publicApiTools(url: string): McpTool[] | null {
  const app = publicApiPlugin(url);
  return app ? [tools[app.id]] : null;
}

async function readApi(url: URL) {
  const res = await fetch(url, { headers: { Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(res.status === 404 ? "No matching entry found." : `Service temporarily unavailable (${res.status}). Try again later.`);
  // Bound response parsing for public, untrusted services.
  const reader = res.body?.getReader();
  if (!reader) throw new Error("Service returned an empty response.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 512000) { await reader.cancel(); throw new Error("Service response is too large."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function publicApiCall(url: string, method: string, params?: unknown): Promise<unknown> {
  const app = publicApiPlugin(url);
  if (!app) throw new Error("Unsupported public service.");
  if (method === "tools/list") return { tools: publicApiTools(url)?.map((tool) => ({ ...tool, annotations: { readOnlyHint: true } })) };
  if (method !== "tools/call") throw new Error("Unsupported public service action.");
  const input = z.object({ name: z.string(), arguments: z.unknown().optional() }).parse(params);
  if (input.name !== tools[app.id].name) throw new Error("Action not available from this service.");
  let result: unknown;
  if (app.id === "frankfurter") {
    const args = schemas.convert_currency.parse(input.arguments);
    const endpoint = new URL(`${app.url}/latest`);
    endpoint.searchParams.set("base", args.from);
    endpoint.searchParams.set("symbols", args.to);
    const data = await readApi(endpoint);
    const rate = args.from === args.to ? 1 : data.rates?.[args.to];
    if (typeof rate !== "number" || !Number.isFinite(rate)) throw new Error("Currency not supported by this service.");
    result = { source: endpoint.toString(), date: data.date, base: args.from, target: args.to, amount: args.amount, rate, converted: Math.round(args.amount * rate * 100) / 100, notice: "Dated reference rate, not a real-time trading quote." };
  } else if (app.id === "open-library") {
    const args = schemas.search_books.parse(input.arguments);
    const endpoint = new URL(app.url);
    endpoint.searchParams.set("q", args.query);
    endpoint.searchParams.set("limit", String(args.limit));
    endpoint.searchParams.set("fields", "key,title,author_name,first_publish_year");
    const data = await readApi(endpoint);
    result = { source: endpoint.toString(), total: data.numFound, books: (data.docs ?? []).slice(0, args.limit).map((book: { key: string; title: string; author_name?: string[]; first_publish_year?: number }) => ({ title: book.title, authors: book.author_name, firstPublished: book.first_publish_year, source: /^\/works\/[A-Za-z0-9]+$/.test(book.key) ? `https://openlibrary.org${book.key}` : "https://openlibrary.org" })) };
  } else {
    const args = schemas.define_word.parse(input.arguments);
    const endpoint = new URL(`${app.url}/${encodeURIComponent(args.word.toLowerCase())}`);
    const data = await readApi(endpoint);
    result = { source: endpoint.toString(), entries: data.slice(0, 3).map((entry: Record<string, unknown>) => ({ word: entry.word, phonetic: entry.phonetic, meanings: entry.meanings, license: entry.license, sourceUrls: entry.sourceUrls })) };
  }
  return { content: [{ type: "text", text: JSON.stringify(result) }] };
}