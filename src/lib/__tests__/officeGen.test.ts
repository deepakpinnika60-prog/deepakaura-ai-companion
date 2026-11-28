import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { buildDocx, buildXlsx } from "../officeGen";

const unzip = async (b: Blob, f: string) => (await JSZip.loadAsync(await b.arrayBuffer())).file(f)!.async("string");

describe("office files open cleanly", () => {
  it("Word tables include a column grid (Word asks to repair otherwise)", async () => {
    const xml = await unzip(await buildDocx({ title: "T", sections: [{ table: { columns: ["A", "B", "C"], rows: [["1", "2", "3"]] } }] }), "word/document.xml");
    expect(xml).toMatch(/<w:tblGrid>(<w:gridCol [^>]*\/>){3}<\/w:tblGrid>/);
  });
  it("Excel workbook has a Normal cell style", async () => {
    const xml = await unzip(await buildXlsx([{ name: "S", columns: ["A"], rows: [[1]] }]), "xl/styles.xml");
    expect(xml).toContain('<cellStyle name="Normal"');
  });
});
