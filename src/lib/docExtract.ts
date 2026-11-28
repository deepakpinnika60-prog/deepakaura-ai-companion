/**
 * Browser-side document text extraction (PDF, PPTX, DOCX, XLSX, text/code).
 * Libraries are lazy-imported so SSR never evaluates them.
 */
export const MAX_DOC_BYTES = 50 * 1024 * 1024; // phones run out of memory above this
export const MAX_DOC_CHARS = 180_000; // what we pass to the model per document

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");

const xmlText = (xml: string) =>
  decode(
    xml
      .replace(/<\/w:tc>/g, " | ")
      .replace(/<\/a:p>|<\/w:p>|<\/w:tr>|<\/row>/g, "\n")
      .replace(/<w:tab\/>|<w:br\/>/g, " ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .trim();

const num = (p: string) => Number(p.match(/(\d+)\.xml$/)?.[1] ?? 0);

async function pdfText(buf: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: buf }).promise.catch((e: { name?: string }) => {
    if (e?.name === "PasswordException") throw new Error("This PDF is password-protected. Remove the password and upload again.");
    throw new Error("This PDF looks damaged and can't be opened.");
  });
  const out: string[] = [];
  let total = 0;
  for (let i = 1; i <= doc.numPages && total < MAX_DOC_CHARS; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const t = tc.items
      .map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : ""))
      .join("")
      .replace(/[ \t]+/g, " ")
      .replace(/\n\s+/g, "\n")
      .trim();
    out.push(`[Page ${i}]\n${t}`);
    total += t.length;
  }
  return `(${doc.numPages} pages)\n` + out.join("\n\n");
}

/** Excel: rebuild each sheet as rows of "A | B | C" with shared strings resolved. */
async function xlsxText(zip: import("jszip")): Promise<string> {
  const sharedXml = zip.file("xl/sharedStrings.xml") ? await zip.file("xl/sharedStrings.xml")!.async("string") : "";
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")),
  );
  const sheets = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b));
  const parts = await Promise.all(
    sheets.map(async (n) => {
      const xml = await zip.file(n)!.async("string");
      const rows = [...xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) =>
        [...r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)]
          .map((c) => {
            const attrs = c[1] ?? "";
            const body = c[2] ?? "";
            const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? body.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? "";
            return /t="s"/.test(attrs) ? shared[Number(v)] ?? "" : decode(v);
          })
          .join(" | "),
      );
      return `[Sheet ${num(n)}]\n${rows.filter((r) => r.replace(/[|\s]/g, "")).join("\n")}`;
    }),
  );
  return `(${sheets.length} sheets)\n` + parts.join("\n\n");
}

async function zipText(buf: ArrayBuffer, kind: "pptx" | "docx" | "xlsx"): Promise<string> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files);
  if (kind === "docx") return xmlText(await zip.file("word/document.xml")!.async("string"));
  if (kind === "pptx") {
    const slides = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b));
    const parts = await Promise.all(slides.map(async (n) => `[Slide ${num(n)}]\n${xmlText(await zip.file(n)!.async("string"))}`));
    return `(${slides.length} slides)\n` + parts.join("\n\n");
  }
  return xlsxText(zip);
}

export async function extractDocText(file: File): Promise<string> {
  if (file.size > MAX_DOC_BYTES) throw new Error("File is larger than 50 MB.");
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  let text: string;
  if (file.type === "application/pdf" || name.endsWith(".pdf")) text = await pdfText(buf);
  else if (name.endsWith(".pptx")) text = await zipText(buf, "pptx");
  else if (name.endsWith(".docx")) text = await zipText(buf, "docx");
  else if (name.endsWith(".xlsx")) text = await zipText(buf, "xlsx");
  else if (/\.(ppt|doc|xls)$/.test(name)) throw new Error("Old Office format — please save as .pptx / .docx / .xlsx or PDF.");
  else {
    text = new TextDecoder().decode(buf);
    if (text.slice(0, 4000).includes("\u0000")) throw new Error("This file type can't be read. Upload a PDF, Word, Excel, PowerPoint or text file.");
  }
  text = text.trim();
  if (!text) throw new Error("No readable text found in this file (it may be a scanned image — upload it as a photo).");
  return text.length > MAX_DOC_CHARS ? text.slice(0, MAX_DOC_CHARS) + "\n…[truncated]" : text;
}
