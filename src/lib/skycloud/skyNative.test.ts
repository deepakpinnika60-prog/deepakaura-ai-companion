import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { fork, type ChildProcess } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, symlinkSync } from "node:fs";
import path from "node:path";
import os from "node:os";
let dir = "", child: ChildProcess, seq = 0;
const waits = new Map<number, (v: Record<string, unknown>) => void>();
const ask = (action: Record<string, unknown>) => new Promise<Record<string, unknown>>((resolve) => { const id = ++seq; waits.set(id, resolve); child.send({ kind: "sky", id, op: "act", action }); });
beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "shadow-native-"));
  writeFileSync(path.join(dir, "helper.mjs"), readFileSync("public/companion/aura-companion.mjs", "utf8").replace("const PORT = 47821;", "const PORT = 0;"));
  child = fork(path.join(dir, "helper.mjs"), [], { stdio: "ignore", env: { ...process.env, HOME: dir, USERPROFILE: dir } });
  child.on("message", (m: Record<string, unknown>) => { waits.get(m["id"] as number)?.(m); waits.delete(m["id"] as number); });
});
afterAll(() => { child?.kill(); rmSync(dir, { recursive: true, force: true }); });
describe("real native bulk organization, no model or Windows shell", () => {
  it("previews without touching files, then groups and verifies the real files", async () => {
    const root = path.join(dir, "Downloads"); mkdirSync(root);
    writeFileSync(path.join(root, "చిత్రం.png"), "image"); writeFileSync(path.join(root, "notes.pdf"), "pdf"); writeFileSync(path.join(root, "data.csv"), "csv");
    const p = await ask({ type: "files", op: "organize", path: "Downloads" });
    expect(p["ok"]).toBe(true); expect(p["result"]).toContain("organization preview: 3"); expect(existsSync(path.join(root, "Images"))).toBe(false);
    const r = await ask({ type: "files", op: "organize", path: "Downloads", to: "Downloads" });
    expect(r["result"]).toContain("organization verified: 3 moved");
    expect(readFileSync(path.join(root, "Images", "చిత్రం.png"), "utf8")).toBe("image"); expect(existsSync(path.join(root, "notes.pdf"))).toBe(false);
    expect((await ask({ type: "files", op: "organize", path: "Downloads", to: "Downloads" }))["result"]).toContain("0 moved");
  });
  it("preserves collisions, private/hidden files and symbolic links", async () => {
    const root = path.join(dir, "Documents"); mkdirSync(path.join(root, "Documents"), { recursive: true });
    writeFileSync(path.join(root, "a.pdf"), "original"); writeFileSync(path.join(root, "Documents", "a.pdf"), "existing"); writeFileSync(path.join(root, ".env"), "private"); writeFileSync(path.join(root, "passwords.txt"), "private");
    symlinkSync(path.join(root, "a.pdf"), path.join(root, "linked.pdf"));
    const r = await ask({ type: "files", op: "organize", path: "Documents", to: "Documents" });
    expect(r["result"]).toContain("organization incomplete: 0 moved, 1 skipped");
    expect(readFileSync(path.join(root, "Documents", "a.pdf"), "utf8")).toBe("existing"); expect(readFileSync(path.join(root, "a.pdf"), "utf8")).toBe("original"); expect(existsSync(path.join(root, ".env"))).toBe(true); expect(existsSync(path.join(root, "passwords.txt"))).toBe(true); expect(existsSync(path.join(root, "linked.pdf"))).toBe(true);
  });
  it("refuses a redirected group folder without moving the source", async () => {
    const root = path.join(dir, "Pictures"), elsewhere = path.join(dir, "elsewhere"); mkdirSync(root); mkdirSync(elsewhere);
    writeFileSync(path.join(root, "a.png"), "image"); symlinkSync(elsewhere, path.join(root, "Images"));
    const r = await ask({ type: "files", op: "organize", path: "Pictures", to: "Pictures" });
    expect(r["result"]).toContain("destination is redirected"); expect(existsSync(path.join(elsewhere, "a.png"))).toBe(false); expect(existsSync(path.join(root, "a.png"))).toBe(true);
  });
});
