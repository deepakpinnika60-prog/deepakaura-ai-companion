/**
 * Browser-only Office/file generators for AURA chat widgets.
 * Real, openable files: DOCX, PPTX, XLSX (OOXML via JSZip), PDF (jsPDF), WAV.
 */
import JSZip from "jszip";

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export type DocSection = { heading?: string; body?: string; bullets?: string[]; table?: { columns: string[]; rows: (string | number)[][] } };
export type DocSpec = { title: string; subtitle?: string; sections: DocSection[] };
export type Slide = { title: string; kicker?: string; layout?: "bullets" | "stats" | "split" | "timeline" | "quote"; bullets?: string[]; stats?: { value: string; label: string }[]; left?: { title: string; bullets: string[] }; right?: { title: string; bullets: string[] }; quote?: string; notes?: string; image?: string };

/** Free topic photo (no credits). `prompt` is a short English scene description. */
export function slideImageUrl(prompt: string, w = 960, h = 720) {
  const seed = [...prompt].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 100000;
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(`${prompt}, cinematic editorial photograph, soft light, high detail`)}?width=${w}&height=${h}&nologo=true&seed=${seed}`;
}
async function fetchImage(url: string, ms = 25000): Promise<Uint8Array | null> {
  try {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
    const r = await fetch(url, { signal: c.signal }); clearTimeout(t);
    if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/jpeg")) return null;
    return new Uint8Array(await r.arrayBuffer());
  } catch { return null; }
}
const pic = (id: number, rid: string, x: number, y: number, w: number, h: number) =>
  `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Photo${id}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
export type SheetSpec = { name?: string; columns: string[]; rows: (string | number)[][] };

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

export function safeName(s: string, ext: string) {
  const base = (s || "aura").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_").slice(0, 60) || "aura";
  return `${base}.${ext}`;
}

/* ---------------- DOCX ---------------- */
export async function buildDocx(d: DocSpec): Promise<Blob> {
  const INK = "1E1C19", COPPER = "B5652E", SAND = "F7F3EC", LINE = "E2D6C8";
  const r = (t: string, o: { b?: boolean; i?: boolean; c?: string; sz?: number; f?: string; caps?: boolean; sp?: number } = {}) =>
    `<w:r><w:rPr>${o.f ? `<w:rFonts w:ascii="${o.f}" w:hAnsi="${o.f}" w:cs="${o.f}"/>` : ""}${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}${o.caps ? "<w:caps/>" : ""}${o.sp ? `<w:spacing w:val="${o.sp}"/>` : ""}${o.c ? `<w:color w:val="${o.c}"/>` : ""}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ""}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const P = (runs: string, ppr = "") => `<w:p><w:pPr>${ppr}</w:pPr>${runs}</w:p>`;
  const shd = (fill: string) => `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`;
  const noB = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((x) => `<w:${x} w:val="nil"/>`).join("")}</w:tblBorders>`;
  const box = (fill: string, inner: string, left?: string) =>
    `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${noB}<w:tblCellMar><w:top w:w="200" w:type="dxa"/><w:left w:w="280" w:type="dxa"/><w:bottom w:w="200" w:type="dxa"/><w:right w:w="280" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="9506"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="5000" w:type="pct"/>${shd(fill)}${left ? `<w:tcBorders><w:left w:val="single" w:sz="36" w:color="${left}"/></w:tcBorders>` : ""}</w:tcPr>${inner}</w:tc></w:tr></w:tbl>${P("", '<w:spacing w:after="60"/>')}`;
  const table = (t: NonNullable<DocSection["table"]>) => {
    const n = Math.max(1, t.columns.length), w = Math.floor(9506 / n);
    const num = (v: unknown) => typeof v === "number" || /^[₹$€]?\s?-?[\d,]+(\.\d+)?%?$/.test(String(v ?? "").trim());
    const cell = (v: unknown, head: boolean, fill?: string) =>
      `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${fill ? shd(fill) : ""}<w:vAlign w:val="center"/></w:tcPr>${P(r(String(v ?? ""), head ? { b: true, c: "FFFFFF", sz: 19, caps: true, sp: 10 } : { sz: 20, c: "2A2724" }), `<w:spacing w:before="0" w:after="0"/>${!head && num(v) ? '<w:jc w:val="right"/>' : ""}`)}</w:tc>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:right w:val="nil"/><w:insideV w:val="nil"/><w:bottom w:val="single" w:sz="12" w:color="${COPPER}"/><w:insideH w:val="single" w:sz="4" w:color="${LINE}"/></w:tblBorders><w:tblCellMar><w:top w:w="110" w:type="dxa"/><w:left w:w="160" w:type="dxa"/><w:bottom w:w="110" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${t.columns.map(() => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>` +
      `<w:tr><w:trPr><w:tblHeader/></w:trPr>${t.columns.map((c) => cell(c, true, INK)).join("")}</w:tr>` +
      t.rows.map((row, ri) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${t.columns.map((_, i) => cell(row[i], false, ri % 2 ? SAND : undefined)).join("")}</w:tr>`).join("") +
      `</w:tbl>${P("", '<w:spacing w:after="120"/>')}`;
  };
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  // Cover band
  let body = box(INK,
    P(r("AURA  ·  DOCUMENT", { b: true, c: "C8814A", sz: 18, sp: 40 }), '<w:spacing w:before="200" w:after="200"/>') +
    P(r(d.title, { b: true, c: "F4EFE8", sz: 60, f: "Georgia" }), '<w:spacing w:after="160" w:line="240" w:lineRule="auto"/>') +
    (d.subtitle ? P(r(d.subtitle, { i: true, c: "D9CFC2", sz: 26, f: "Georgia" }), '<w:spacing w:after="200"/>') : "") +
    P(r(date, { c: "A39C92", sz: 18, caps: true, sp: 20 }), '<w:spacing w:before="120" w:after="200"/>'), "C8814A");
  // Contents strip
  const heads = (d.sections ?? []).map((s) => s.heading).filter(Boolean) as string[];
  if (heads.length >= 3) {
    body += P(r("IN THIS DOCUMENT", { b: true, c: COPPER, sz: 17, sp: 30 }), '<w:spacing w:before="120" w:after="80"/>');
    heads.forEach((h, i) => (body += P(r(String(i + 1).padStart(2, "0") + "   ", { b: true, c: COPPER, sz: 20, f: "Georgia" }) + r(h, { sz: 20, c: "3A3632" }), `<w:spacing w:after="40"/><w:pBdr><w:bottom w:val="dotted" w:sz="4" w:space="4" w:color="${LINE}"/></w:pBdr>`)));
    body += P("", '<w:spacing w:after="160"/>');
  }
  let hn = 0;
  for (const s of d.sections ?? []) {
    if (s.heading) {
      hn++;
      body += P(r(String(hn).padStart(2, "0"), { b: true, c: COPPER, sz: 20, sp: 20 }), '<w:pStyle w:val="Kicker"/>');
      body += P(r(s.heading), '<w:pStyle w:val="Heading1"/>');
    }
    const paras = (s.body ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    paras.forEach((para, i) => {
      const callout = /^(>|key (takeaway|point|insight)s?:|note:|important:|summary:)/i.test(para);
      if (callout) body += box("FBF4EC", P(r(para.replace(/^>\s*/, ""), { i: true, c: "3A2A1E", sz: 23, f: "Georgia" }), '<w:spacing w:after="0"/>'), "C8814A");
      else body += P(r(para, i === 0 && s.heading ? { sz: 24, c: "2A2724" } : {}), i === 0 && s.heading ? '<w:spacing w:after="160" w:line="300" w:lineRule="auto"/>' : "");
    });
    for (const bl of s.bullets ?? []) {
      const m = /^([^:–—]{2,40})[:–—]\s+(.+)$/.exec(bl);
      body += P(r("■  ", { c: "C8814A", sz: 14 }) + (m ? r(m[1] + ": ", { b: true, c: INK }) + r(m[2]) : r(bl)), '<w:spacing w:after="80"/><w:ind w:left="400" w:hanging="300"/>');
    }
    if (s.table?.columns?.length) body += table(s.table);
  }

  const styles = `${XML}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:color w:val="3A3632"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:b/><w:sz w:val="56"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Kicker"><w:name w:val="Kicker"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="0"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="160"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="${LINE}"/></w:pBdr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:b/><w:color w:val="${INK}"/><w:sz w:val="36"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style>
</w:styles>`;
  const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const header = `${XML}<w:hdr ${W_NS}>${P(r(d.title.slice(0, 70), { c: "A39C92", sz: 16, caps: true, sp: 20 }), `<w:jc w:val="right"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="${LINE}"/></w:pBdr>`)}</w:hdr>`;
  const footer = `${XML}<w:ftr ${W_NS}><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="${LINE}"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="9500"/></w:tabs></w:pPr>${r("Crafted with AURA", { c: "B5652E", sz: 16, b: true })}<w:r><w:rPr><w:color w:val="A39C92"/><w:sz w:val="16"/></w:rPr><w:tab/><w:t xml:space="preserve">Page </w:t></w:r><w:r><w:rPr><w:color w:val="A39C92"/><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="A39C92"/><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:color w:val="A39C92"/><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`);
  zip.file("_rels/.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/_rels/document.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`);
  zip.file("word/styles.xml", styles);
  zip.file("word/header1.xml", header);
  zip.file("word/footer1.xml", footer);
  zip.file("word/document.xml", `${XML}<w:document ${W_NS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="560" w:footer="560" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

/* ---------------- XLSX ---------------- */
function colName(i: number) {
  let s = "";
  i++;
  while (i > 0) {
    const m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
}

export async function buildXlsx(sheets: SheetSpec[]): Promise<Blob> {
  const zip = new JSZip();
  const list = sheets.length ? sheets : [{ name: "Sheet1", columns: [], rows: [] }];
  // styles: 1 header, 2 text, 3 text zebra, 4 number, 5 number zebra, 6 total text, 7 total number
  const cellXml = (v: unknown, ref: string, head: boolean, zebra = false, total = false) => {
    const isNum = (typeof v === "number" && Number.isFinite(v)) || String(v ?? "").startsWith("=") || /^-?\d+(\.\d+)?$/.test(String(v ?? ""));
    const st = ` s="${head ? 1 : total ? (isNum ? 7 : 6) : isNum ? (zebra ? 5 : 4) : zebra ? 3 : 2}"`;
    if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
    const s = String(v ?? "");
    if (s.startsWith("=")) return `<c r="${ref}"${st}><f>${esc(s.slice(1))}</f></c>`;
    if (s !== "" && /^-?\d+(\.\d+)?$/.test(s)) return `<c r="${ref}"${st}><v>${s}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${esc(s)}</t></is></c>`;
  };
  list.forEach((sh, si) => {
    const rows = [sh.columns, ...sh.rows];
    const widths = sh.columns.map((c, i) => Math.min(55, Math.max(12, String(c).length + 5, ...sh.rows.map((r) => String(r[i] ?? "").length + 4))));
    const data = rows
      .map((r, ri) => { const total = ri > 0 && /^(grand\s+)?total|^sum\b|^net\b/i.test(String(r[0] ?? "")); return `<row r="${ri + 1}"${ri === 0 ? ' ht="26" customHeight="1"' : ' ht="20" customHeight="1"'}>${r.map((v, ci) => cellXml(v, `${colName(ci)}${ri + 1}`, ri === 0, ri % 2 === 0, total)).join("")}</row>`; })
      .join("");
    zip.file(
      `xl/worksheets/sheet${si + 1}.xml`,
      `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" showGridLines="0" zoomScale="110"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : ""}<sheetData>${data}</sheetData>${sh.columns.length ? `<autoFilter ref="A1:${colName(sh.columns.length - 1)}${rows.length}"/>` : ""}</worksheet>`,
    );
  });
  const names = list.map((s, i) => esc((s.name || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, "").slice(0, 31) || `Sheet${i + 1}`));
  zip.file("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  zip.file("_rels/.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##;[Red]-#,##0.##"/></numFmts><fonts count="4"><font><sz val="11"/><color rgb="FF2A2724"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF2A2724"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF1E1C19"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1E1C19"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF7F3EC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3E3D3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="4"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="medium"><color rgb="FFC8814A"/></bottom><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE7DCCF"/></bottom><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FFC8814A"/></top><bottom style="double"><color rgb="FFC8814A"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left" indent="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf><xf numFmtId="164" fontId="2" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf><xf numFmtId="164" fontId="2" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf><xf numFmtId="0" fontId="3" fillId="4" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf><xf numFmtId="164" fontId="3" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** Tiny spreadsheet evaluator for the in-chat preview (SUM/AVERAGE/MIN/MAX/COUNT, + - * /, cell refs). */
export function evalSheet(columns: string[], rows: (string | number)[][]): (string | number)[][] {
  const grid = [columns as (string | number)[], ...rows];
  const cache = new Map<string, number | string>();
  const refVal = (ref: string, depth: number): number => {
    const m = /^([A-Z]+)(\d+)$/.exec(ref);
    if (!m) return 0;
    const c = [...m[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const r = Number(m[2]) - 1;
    const v = get(r, c, depth);
    return typeof v === "number" ? v : Number(v) || 0;
  };
  const range = (a: string, b: string, depth: number) => {
    const pa = /^([A-Z]+)(\d+)$/.exec(a), pb = /^([A-Z]+)(\d+)$/.exec(b);
    if (!pa || !pb) return [];
    const ci = (s: string) => [...s].reduce((x, ch) => x * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const out: number[] = [];
    for (let r = Math.min(+pa[2], +pb[2]); r <= Math.max(+pa[2], +pb[2]); r++)
      for (let c = Math.min(ci(pa[1]), ci(pb[1])); c <= Math.max(ci(pa[1]), ci(pb[1])); c++) {
        const v = get(r - 1, c, depth);
        const n = typeof v === "number" ? v : Number(v);
        if (v !== "" && Number.isFinite(n)) out.push(n);
      }
    return out;
  };
  const get = (r: number, c: number, depth: number): number | string => {
    const key = `${r},${c}`;
    if (cache.has(key)) return cache.get(key)!;
    const raw = grid[r]?.[c] ?? "";
    if (typeof raw !== "string" || !raw.startsWith("=") || depth > 20) return raw;
    let expr = raw.slice(1).toUpperCase();
    const fns: Record<string, (n: number[]) => number> = {
      SUM: (n) => n.reduce((a, b) => a + b, 0),
      AVERAGE: (n) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0),
      MIN: (n) => (n.length ? Math.min(...n) : 0),
      MAX: (n) => (n.length ? Math.max(...n) : 0),
      COUNT: (n) => n.length,
    };
    expr = expr.replace(/(SUM|AVERAGE|MIN|MAX|COUNT)\(([^()]*)\)/g, (_, fn: string, args: string) => {
      const nums = args.split(",").flatMap((a) => {
        const [x, y] = a.trim().split(":");
        return y ? range(x, y, depth + 1) : [/^[A-Z]+\d+$/.test(x) ? refVal(x, depth + 1) : Number(x) || 0];
      });
      return String(fns[fn](nums));
    });
    expr = expr.replace(/[A-Z]+\d+/g, (ref) => String(refVal(ref, depth + 1)));
    let val: number | string = "#ERR";
    if (/^[\d+\-*/().\s]+$/.test(expr)) {
      try {
        const n = Function(`"use strict";return (${expr})`)() as number;
        if (Number.isFinite(n)) val = Math.round(n * 100) / 100;
      } catch {
        /* keep #ERR */
      }
    }
    cache.set(key, val);
    return val;
  };
  return rows.map((r, ri) => columns.map((_, ci) => get(ri + 1, ci, 0)));
}

/* ---------------- PPTX ---------------- */
const NS_A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const NS_P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';

function textBox(id: number, name: string, x: number, y: number, w: number, h: number, paras: string) {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
}
const run = (t: string, sz: number, color: string, bold = false) =>
  `<a:r><a:rPr lang="en-US" sz="${sz}" b="${bold ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${esc(t)}</a:t></a:r>`;

export const DECK_THEMES = {
  aura: { bg: "16181C", card: "22252B", ink: "F4EFE8", mute: "A39C92", accent: "C8814A", light: false },
  navy: { bg: "0F1B33", card: "1A2A4A", ink: "F2F5FA", mute: "9AA8C2", accent: "E8B04B", light: false },
  ivory: { bg: "F7F3EC", card: "FFFFFF", ink: "1E1C19", mute: "6F675D", accent: "B5652E", light: true },
} as const;
export type DeckTheme = keyof typeof DECK_THEMES;
const rect = (id: number, x: number, y: number, w: number, h: number, color: string, round = false) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Shape${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm><a:prstGeom prst="${round ? "roundRect" : "rect"}"><a:avLst>${round ? '<a:gd name="adj" fmla="val 8000"/>' : ""}</a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
const runF = (t: string, sz: number, color: string, bold = false, font = "Calibri") =>
  `<a:r><a:rPr lang="en-US" sz="${sz}" b="${bold ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="${font}"/></a:rPr><a:t>${esc(t)}</a:t></a:r>`;
const tb = (id: number, x: number, y: number, w: number, h: number, paras: string) => textBox(id, `T${id}`, Math.round(x), Math.round(y), Math.round(w), Math.round(h), paras);

export async function buildPptx(title: string, slides: Slide[], theme: DeckTheme | string = "aura"): Promise<Blob> {
  const T = DECK_THEMES[(theme in DECK_THEMES ? theme : "aura") as DeckTheme];
  const W = 12192000, H = 6858000, M = 685800;
  const HF = "Georgia";
  const all: Slide[] = [{ title, bullets: [] }, ...slides];
  const zip = new JSZip();
  const imgs = await Promise.all(all.map((s, i) => {
    const want = i === 0 ? (s.image || title) : s.image && s.layout !== "quote" && s.layout !== "stats" && s.layout !== "split" ? s.image : "";
    if (!want) return Promise.resolve(null);
    const u = slideImageUrl(want, 640, 900);
    return new Promise<void>((r) => setTimeout(r, i * 400)).then(() => fetchImage(u)).then((x) => x ?? fetchImage(u));
  }));
  all.forEach((s, i) => {
    const isCover = i === 0;
    const img = imgs[i];
    if (img) zip.file(`ppt/media/image${i + 1}.jpg`, img);
    const CW = img && !isCover ? W * 0.6 : W;
    const bgc = isCover || s.layout === "quote" ? (T.light ? "1E1C19" : T.bg) : T.bg;
    const ink = isCover && T.light ? "F7F3EC" : T.ink;
    const bg = `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgc}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`;
    let id = 2; let sh = "";
    if (isCover) {
      sh += rect(id++, W * 0.62, 0, W * 0.38, H, T.accent);
      if (img) sh += pic(id++, "rId2", W * 0.62 + 90000, 0, W * 0.38 - 90000, H);
      else sh += rect(id++, W * 0.62 + M * 0.6, H * 0.18, W * 0.38 - M * 1.2, H * 0.64, bgc, true);
      sh += tb(id++, M, H * 0.2, W * 0.55, 400000, `<a:p>${runF("PRESENTATION", 1400, T.accent, true)}</a:p>`);
      sh += tb(id++, M, H * 0.28, W * 0.55, H * 0.42, `<a:p>${runF(s.title, 4800, ink, true, HF)}</a:p>`);
      sh += tb(id++, M, H * 0.78, W * 0.55, 400000, `<a:p>${runF(`${slides.length} slides  ·  Crafted by AURA`, 1600, T.mute)}</a:p>`);
      if (!img) sh += tb(id++, W * 0.62 + M, H * 0.42, W * 0.38 - M * 2, 900000, `<a:p><a:pPr algn="ctr"/>${runF("AURA", 4400, T.accent, true, HF)}</a:p>`);
    } else {
      const lay = s.layout ?? (s.stats?.length ? "stats" : s.left ? "split" : s.quote ? "quote" : "bullets");
      sh += rect(id++, 0, 0, 120000, H, T.accent);
      if (lay !== "quote") {
        sh += tb(id++, M, M * 0.6, CW - M * 2, 350000, `<a:p>${runF((s.kicker || `${String(i).padStart(2, "0")}`).toUpperCase(), 1300, T.accent, true)}</a:p>`);
        sh += tb(id++, M, M * 0.6 + 380000, CW - M * 2, 900000, `<a:p>${runF(s.title, 3600, T.ink, true, HF)}</a:p>`);
      }
      const top = M * 0.6 + 1450000, bh = H - top - M * 1.1;
      if (lay === "stats") {
        const st = (s.stats ?? []).slice(0, 4); const n = Math.max(1, st.length); const gap = 300000;
        const cw = (CW - M * 2 - gap * (n - 1)) / n;
        st.forEach((k, j) => {
          const x = M + j * (cw + gap);
          sh += rect(id++, x, top, cw, bh * 0.75, T.card, true);
          sh += rect(id++, x, top, cw, 70000, T.accent);
          sh += tb(id++, x + 250000, top + 400000, cw - 500000, 1300000, `<a:p>${runF(k.value, 5400, T.accent, true, HF)}</a:p>`);
          sh += tb(id++, x + 250000, top + 1800000, cw - 500000, 1000000, `<a:p>${runF(k.label, 1800, T.ink)}</a:p>`);
        });
        if (s.bullets?.length) sh += tb(id++, M, top + bh * 0.8, CW - M * 2, bh * 0.2, `<a:p>${runF(s.bullets.join("  ·  "), 1500, T.mute)}</a:p>`);
      } else if (lay === "split") {
        const cw = (CW - M * 2 - 300000) / 2;
        [s.left, s.right].forEach((c, j) => {
          if (!c) return; const x = M + j * (cw + 300000);
          sh += rect(id++, x, top, cw, bh, j ? T.accent : T.card, true);
          const fg = j ? (T.light ? "FFFFFF" : T.bg) : T.ink;
          sh += tb(id++, x + 300000, top + 250000, cw - 600000, 600000, `<a:p>${runF(c.title, 2400, fg, true, HF)}</a:p>`);
          sh += tb(id++, x + 300000, top + 950000, cw - 600000, bh - 1100000, c.bullets.map((b) => `<a:p><a:pPr marL="285750" indent="-285750"><a:spcBef><a:spcPts val="900"/></a:spcBef><a:buChar char="—"/></a:pPr>${runF(b, 1800, fg)}</a:p>`).join(""));
        });
      } else if (lay === "timeline") {
        const it = (s.bullets ?? []).slice(0, 5); const n = Math.max(1, it.length); const cw = (CW - M * 2) / n;
        sh += rect(id++, M, top + 600000, CW - M * 2, 40000, T.mute);
        it.forEach((b, j) => {
          const x = M + j * cw;
          sh += rect(id++, x, top + 420000, 400000, 400000, T.accent, true);
          sh += tb(id++, x, top + 470000, 400000, 300000, `<a:p><a:pPr algn="ctr"/>${runF(String(j + 1), 1600, T.light ? "FFFFFF" : T.bg, true)}</a:p>`);
          sh += tb(id++, x, top + 1100000, cw - 200000, bh - 1200000, `<a:p>${runF(b, 1700, T.ink)}</a:p>`);
        });
      } else if (lay === "quote") {
        sh += tb(id++, M * 1.5, H * 0.2, W - M * 3, H * 0.45, `<a:p>${runF(`“${s.quote || s.title}”`, 4000, T.ink, false, HF)}</a:p>`);
        sh += tb(id++, M * 1.5, H * 0.72, W - M * 3, 400000, `<a:p>${runF(s.quote ? s.title : "", 1600, T.accent, true)}</a:p>`);
      } else {
        const bl = s.bullets ?? []; const two = bl.length > 4; const cw = two ? (CW - M * 2 - 300000) / 2 : CW - M * 2;
        const rows = two ? Math.ceil(bl.length / 2) : bl.length; const rh = Math.min(1000000, (bh - 150000 * rows) / Math.max(1, rows));
        bl.forEach((b, j) => {
          const col = two ? j % 2 : 0, row = two ? Math.floor(j / 2) : j;
          const x = M + col * (cw + 300000), y = top + row * (rh + 150000);
          sh += rect(id++, x, y, cw, rh, T.card, true);
          sh += tb(id++, x + 200000, y + rh / 2 - 220000, 600000, 440000, `<a:p>${runF(String(j + 1).padStart(2, "0"), 2000, T.accent, true, HF)}</a:p>`);
          sh += tb(id++, x + 850000, y + 80000, cw - 1050000, rh - 160000, `<a:p>${runF(b, rh < 700000 ? 1500 : 1800, T.ink)}</a:p>`);
        });
      }
      if (img) sh += pic(id++, "rId2", W * 0.6, 0, W * 0.4, H);
      sh += tb(id++, M, H - 450000, CW * 0.6, 300000, `<a:p>${runF(title, 1100, T.mute)}</a:p>`);
      sh += tb(id++, CW - M - 800000, H - 450000, 800000, 300000, `<a:p><a:pPr algn="r"/>${runF(`${i} / ${all.length - 1}`, 1100, T.mute)}</a:p>`);
    }
    const notes = s.notes ? "" : "";
    zip.file(`ppt/slides/slide${i + 1}.xml`, `${XML}<p:sld ${NS_A} ${NS_R} ${NS_P}><p:cSld>${bg}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${sh}${notes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    zip.file(`ppt/slides/_rels/slide${i + 1}.xml.rels`, `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>${img ? `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${i + 1}.jpg"/>` : ""}</Relationships>`);
  });
  const accent = T.accent;
  const emptyTree = `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree>`;
  zip.file("ppt/slideMasters/slideMaster1.xml", `${XML}<p:sldMaster ${NS_A} ${NS_R} ${NS_P}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${emptyTree}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`);
  zip.file("ppt/slideMasters/_rels/slideMaster1.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`);
  zip.file("ppt/slideLayouts/slideLayout1.xml", `${XML}<p:sldLayout ${NS_A} ${NS_R} ${NS_P} type="blank" preserve="1"><p:cSld name="Blank">${emptyTree}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  zip.file("ppt/slideLayouts/_rels/slideLayout1.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`);
  const clr = (n: string, v: string) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`;
  const fill = `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>`;
  const ln = `<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`;
  zip.file("ppt/theme/theme1.xml", `${XML}<a:theme ${NS_A} name="AURA"><a:themeElements><a:clrScheme name="AURA"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>${clr("dk2", "1F2937")}${clr("lt2", "F3F4F6")}${clr("accent1", accent)}${clr("accent2", "EC4899")}${clr("accent3", "10B981")}${clr("accent4", "F59E0B")}${clr("accent5", "3B82F6")}${clr("accent6", "8B5CF6")}${clr("hlink", "2563EB")}${clr("folHlink", "7C3AED")}</a:clrScheme><a:fontScheme name="AURA"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="AURA"><a:fillStyleLst>${fill}${fill}${fill}</a:fillStyleLst><a:lnStyleLst>${ln}${ln}${ln}</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${fill}${fill}${fill}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
  zip.file("ppt/presentation.xml", `${XML}<p:presentation ${NS_A} ${NS_R} ${NS_P} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${all.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  zip.file("ppt/_rels/presentation.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>${all.map((_, i) => `<Relationship Id="rId${i + 3}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join("")}</Relationships>`);
  zip.file("_rels/.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`);
  zip.file("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${all.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}</Types>`);
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}

/* ---------------- PDF ---------------- */
/** Telugu/Hindi etc. aren't in jsPDF's built-in fonts — draw pages on a canvas with the device's fonts instead. */
async function buildPdfCanvas(d: DocSpec): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const S = 2, W = 595 * S, H = 842 * S, M = 50 * S;
  const pages: HTMLCanvasElement[] = [];
  let c!: HTMLCanvasElement, g!: CanvasRenderingContext2D, y = 0;
  const FONT = '"Noto Sans Telugu","Noto Sans","Nirmala UI","Mangal",system-ui,sans-serif';
  const newPage = () => {
    c = document.createElement("canvas"); c.width = W; c.height = H;
    g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.textBaseline = "alphabetic";
    pages.push(c); y = M;
  };
  const need = (h: number) => { if (y + h > H - M) newPage(); };
  const wrap = (t: string, max: number) => {
    const out: string[] = []; let line = "";
    for (const w of t.split(/\s+/)) {
      const test = line ? `${line} ${w}` : w;
      if (g.measureText(test).width > max && line) { out.push(line); line = w; } else line = test;
    }
    if (line) out.push(line);
    return out;
  };
  const para = (t: string, size = 11, bold = false, color = "#282828", indent = 0) => {
    g.font = `${bold ? "bold " : ""}${size * S}px ${FONT}`; g.fillStyle = color;
    for (const l of wrap(t, W - 2 * M - indent * S)) { need(size * 1.6 * S); g.fillText(l, M + indent * S, y + size * S); y += size * 1.6 * S; }
  };
  newPage();
  g.fillStyle = "#1E1C19"; g.fillRect(0, 0, W, 90 * S); g.fillStyle = "#C8814A"; g.fillRect(0, 90 * S, W, 4 * S);
  g.font = `bold ${22 * S}px ${FONT}`; g.fillStyle = "#F4EFE8"; g.fillText(wrap(d.title, W - 2 * M)[0] ?? "", M, 48 * S);
  if (d.subtitle) { g.font = `${11 * S}px ${FONT}`; g.fillText(d.subtitle, M, 74 * S); }
  y = 110 * S;
  for (const s of d.sections ?? []) {
    if (s.heading) { y += 8 * S; need(30 * S); para(s.heading, 15, true, "#B5652E"); g.strokeStyle = "#E2C8B0"; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); y += 6 * S; }
    if (s.body) for (const p of s.body.split(/\n+/)) { para(p); y += 4 * S; }
    for (const b of s.bullets ?? []) { g.fillStyle = "#C8814A"; g.fillRect(M + 4 * S, y + 5 * S, 4.5 * S, 4.5 * S); para(b, 11, false, "#282828", 18); }
    if (s.table?.columns?.length) {
      const cw = (W - 2 * M) / s.table.columns.length;
      const row = (cells: unknown[], head: boolean) => {
        g.font = `${head ? "bold " : ""}${10 * S}px ${FONT}`;
        const lines = cells.map((x) => wrap(String(x ?? ""), cw - 10 * S));
        const h = Math.max(1, ...lines.map((l) => l.length)) * 14 * S + 8 * S;
        need(h);
        if (head) { g.fillStyle = "#1E1C19"; g.fillRect(M, y, W - 2 * M, h); }
        g.fillStyle = head ? "#F4EFE8" : "#1e1e1e";
        lines.forEach((l, i) => l.forEach((t, j) => g.fillText(t, M + i * cw + 5 * S, y + (j + 1) * 14 * S)));
        g.strokeStyle = "#d2d2d2"; g.beginPath(); g.moveTo(M, y + h); g.lineTo(W - M, y + h); g.stroke();
        y += h;
      };
      row(s.table.columns, true);
      for (const r of s.table.rows) row(s.table.columns.map((_, i) => r[i]), false);
      y += 10 * S;
    }
  }
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  pages.forEach((pc, i) => {
    const pg = pc.getContext("2d")!;
    pg.font = `${9 * S}px ${FONT}`; pg.fillStyle = "#969696"; pg.textAlign = "right";
    pg.fillText(`Made with AURA · ${i + 1}/${pages.length}`, W - M, H - 25 * S);
    if (i) pdf.addPage();
    pdf.addImage(pc.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 595.28, 841.89);
  });
  return pdf.output("blob");
}

export async function buildPdf(d: DocSpec): Promise<Blob> {
  if (typeof document !== "undefined" && /[^\u0000-\u00ff•]/.test(JSON.stringify(d).replace(/\\u[0-9a-f]{4}/gi, ""))) return buildPdfCanvas(d);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 50;
  let y = 0;
  pdf.setFillColor(30, 28, 25);
  pdf.rect(0, 0, W, 96, "F");
  pdf.setFillColor(200, 129, 74);
  pdf.rect(0, 96, W, 4, "F");
  pdf.setTextColor(244, 239, 232).setFont("times", "bold").setFontSize(24);
  const tl = pdf.splitTextToSize(d.title, W - 2 * M);
  pdf.text(tl.slice(0, 2), M, 45);
  if (d.subtitle) pdf.setFont("helvetica", "normal").setFontSize(11).text(pdf.splitTextToSize(d.subtitle, W - 2 * M)[0], M, 75);
  y = 120;
  const need = (h: number) => {
    if (y + h > H - M) {
      pdf.addPage();
      y = M;
    }
  };
  const para = (t: string, size = 11, bold = false, color: [number, number, number] = [40, 40, 40], indent = 0) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(...color);
    for (const line of pdf.splitTextToSize(t, W - 2 * M - indent) as string[]) {
      need(size * 1.45);
      pdf.text(line, M + indent, y);
      y += size * 1.45;
    }
  };
  pdf.setFont("helvetica", "bold").setFontSize(8).setTextColor(200, 129, 74);
  pdf.text(`AURA  ·  ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }).toUpperCase()}`, M, 22);
  let hn = 0;
  for (const s of d.sections ?? []) {
    if (s.heading) {
      y += 14;
      need(48);
      hn++;
      pdf.setFillColor(200, 129, 74).rect(M, y - 9, 22, 13, "F");
      pdf.setFont("helvetica", "bold").setFontSize(8).setTextColor(255, 255, 255).text(String(hn).padStart(2, "0"), M + 11, y, { align: "center" });
      y += 18;
      pdf.setFont("times", "bold").setFontSize(17).setTextColor(30, 28, 25);
      for (const l of pdf.splitTextToSize(s.heading, W - 2 * M) as string[]) { need(22); pdf.text(l, M, y); y += 21; }
      pdf.setDrawColor(226, 214, 200).setLineWidth(0.6).line(M, y - 12, W - M, y - 12);
      y += 4;
    }
    const paras = (s.body ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    for (const p of paras) {
      if (/^(>|key (takeaway|point|insight)s?:|note:|important:|summary:)/i.test(p)) {
        pdf.setFont("times", "italic").setFontSize(12);
        const ls = pdf.splitTextToSize(p.replace(/^>\s*/, ""), W - 2 * M - 30) as string[];
        const h = ls.length * 17 + 18; need(h + 6);
        pdf.setFillColor(251, 244, 236).rect(M, y - 12, W - 2 * M, h, "F");
        pdf.setFillColor(200, 129, 74).rect(M, y - 12, 3.5, h, "F");
        pdf.setTextColor(58, 42, 30); ls.forEach((l, k) => pdf.text(l, M + 18, y + 4 + k * 17));
        y += h + 8;
      } else { para(p); y += 5; }
    }
    for (const b of s.bullets ?? []) {
      need(16);
      pdf.setFillColor(200, 129, 74).rect(M + 4, y - 6.5, 4.5, 4.5, "F");
      para(b, 11, false, [40, 40, 40], 18);
      y += 2;
    }
    if (s.table?.columns?.length) {
      let zebra = 0;
      const cols = s.table.columns.length, cw = (W - 2 * M) / cols;
      const row = (cells: unknown[], head: boolean) => {
        const lines = cells.map((c) => pdf.splitTextToSize(String(c ?? ""), cw - 10) as string[]);
        const h = Math.max(...lines.map((l) => l.length)) * 13 + 8;
        need(h);
        if (head) { pdf.setFillColor(30, 28, 25); pdf.rect(M, y - 11, W - 2 * M, h, "F"); } else if (zebra++ % 2) { pdf.setFillColor(247, 243, 236); pdf.rect(M, y - 11, W - 2 * M, h, "F"); }
        pdf.setFont("helvetica", head ? "bold" : "normal").setFontSize(10).setTextColor(...((head ? [244, 239, 232] : [30, 30, 30]) as [number, number, number]));
        lines.forEach((l, i) => pdf.text(l, M + i * cw + 5, y));
        pdf.setDrawColor(210, 210, 210).line(M, y - 11 + h, W - M, y - 11 + h);
        y += h;
      };
      row(s.table.columns, true);
      for (const r of s.table.rows) row(s.table.columns.map((_, i) => r[i]), false);
      y += 10;
    }
  }
  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    pdf.setPage(i);
    pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(150, 150, 150);
    pdf.text(`Made with AURA · Page ${i} of ${n}`, W - M, H - 25, { align: "right" });
  }
  return pdf.output("blob");
}

/* ---------------- Audio ---------------- */
export type Note = { note: string; beats?: number };
const NOTE_IDX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteFreq(n: string): number | null {
  const m = /^([A-Ga-g])([#b]?)(\d)$/.exec(n.trim());
  if (!m) return null;
  const semi = NOTE_IDX[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * Math.pow(2, (semi - 69) / 12);
}

export function scheduleMelody(ctx: BaseAudioContext, dest: AudioNode, notes: Note[], bpm: number, wave: OscillatorType, start: number) {
  const beat = 60 / Math.max(40, Math.min(240, bpm || 110));
  let t = start;
  for (const n of notes) {
    const dur = (n.beats ?? 1) * beat;
    const f = noteFreq(n.note);
    if (f) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.95);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + dur);
    }
    t += dur;
  }
  return t - start;
}

export async function renderWav(notes: Note[], bpm: number, wave: OscillatorType): Promise<Blob> {
  const beat = 60 / Math.max(40, Math.min(240, bpm || 110));
  const total = notes.reduce((a, n) => a + (n.beats ?? 1), 0) * beat + 0.3;
  const rate = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(total * rate), rate);
  scheduleMelody(ctx, ctx.destination, notes, bpm, wave, 0.05);
  const buf = await ctx.startRendering();
  const data = buf.getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); out.setUint32(4, 36 + data.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, "data"); out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
  return new Blob([out], { type: "audio/wav" });
}

/* ---------------- Delivery ---------------- */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
