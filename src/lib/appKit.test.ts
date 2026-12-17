import { describe, expect, it } from "vitest";
import kitCss from "./appKit/kit.css.txt?raw";
import kitJs from "./appKit/kit.js.txt?raw";
import { APP_KIT_GUIDE } from "./appKitGuide";
import { APP_BUILDER_DIRECTIVE } from "./appBuilder";
import { appKitTags, standaloneApp, usesAppKit } from "./appKit";
import { appDocument } from "./auraApps";
import { isUnsafeSubject, parsePhotoRequest, placeholderSvg, usablePhotos } from "./appPhoto";

const KIT_APP = '<!doctype html><html lang="en" data-aura-kit data-theme="dark"><head><title>A</title><style>.mine{color:red}</style></head><body><main>Hi</main></body></html>';
const OLD_APP = "<!doctype html><html><head><title>Old</title><style>body{color:blue}</style></head><body>Old</body></html>";

describe("app kit guide matches the kit", () => {
  it("names only classes the stylesheet defines", () => {
    const classes = [...new Set(APP_KIT_GUIDE.match(/\.k-[a-z0-9-]+/g) ?? [])];
    expect(classes.length).toBeGreaterThan(50);
    expect(classes.filter((name) => !kitCss.includes(name))).toEqual([]);
  });
  it("names only tokens the stylesheet defines", () => {
    const tokens = [...new Set(APP_KIT_GUIDE.match(/--[a-z0-9-]+/g) ?? [])].filter((t) => !["--min", "--w", "--ratio", "--value", "--i"].includes(t));
    expect(tokens.filter((t) => !kitCss.includes(`${t}:`))).toEqual([]);
  });
  it("names only icons the kit draws", () => {
    const list = APP_KIT_GUIDE.match(/Names: ([a-z ]+)\./)?.[1]?.split(" ") ?? [];
    expect(list.length).toBeGreaterThan(50);
    expect(list.filter((name) => !new RegExp(`\\n    ${name}: '`).test(kitJs))).toEqual([]);
  });
  it("names only kit functions that exist", () => {
    const exported = kitJs.match(/const kit = \{([\s\S]*?)\n  \};/)?.[1] ?? "";
    const names = [...new Set([...APP_KIT_GUIDE.matchAll(/\bkit\.([a-zA-Z$]+)/g)].map((m) => m[1] ?? ""))];
    expect(names.length).toBeGreaterThan(20);
    const known = new Set(exported.split(/[\s,]+/).map((part) => part.replace(/[:(].*$/, "")).filter(Boolean));
    expect(names.filter((name) => !known.has(name))).toEqual([]);
    const sounds = APP_KIT_GUIDE.match(/kit\.sound\.play\(([^)]+)\)/)?.[1]?.match(/[a-z]+/g) ?? [];
    expect(sounds.filter((name) => !new RegExp(`\\n    ${name}: \\(`).test(kitJs))).toEqual([]);
  });
  it("names only game engine members that exist", () => {
    const names = [...new Set([...APP_KIT_GUIDE.matchAll(/\bg\.([a-zA-Z]+)/g)].map((m) => m[1] ?? ""))];
    expect(names.length).toBeGreaterThan(20);
    const literal = kitJs.match(/const g = \{([^}]*)\}/)?.[1] ?? "";
    expect(names.filter((name) => !kitJs.includes(`g.${name} = `) && !new RegExp(`\\b${name}\\b`).test(literal))).toEqual([]);
  });
  it("is part of what the builder is told, and the old no-pictures rule is gone", () => {
    expect(APP_BUILDER_DIRECTIVE).toContain(APP_KIT_GUIDE);
    expect(APP_BUILDER_DIRECTIVE).toContain("data-aura-kit");
    expect(APP_BUILDER_DIRECTIVE).not.toMatch(/do not generate or request images/i);
    expect(APP_BUILDER_DIRECTIVE).toMatch(/must show real photographs/);
  });
  it("cannot break out of the tags it is placed in", () => {
    expect(kitJs).not.toMatch(/<\/script/i);
    expect(kitCss).not.toMatch(/<\/style/i);
    expect(() => new Function(kitJs)).not.toThrow();
  });
});

describe("adding the kit to an app", () => {
  it("recognises kit apps and leaves older apps alone", () => {
    expect(usesAppKit(KIT_APP)).toBe(true);
    expect(usesAppKit(OLD_APP)).toBe(false);
    expect(usesAppKit("<html><body><script>kit.toast('hi')</script></body></html>")).toBe(true);
    expect(appDocument(OLD_APP, {}, "c")).not.toContain("data-aura-kit");
  });
  it("places the kit after the storage bridge and before the app's own styles", () => {
    const doc = appDocument(KIT_APP, {}, "c");
    const bridge = doc.indexOf("window.auraStorage"), kit = doc.indexOf("<style data-aura-kit>"), own = doc.indexOf(".mine{color:red}");
    expect(bridge).toBeGreaterThan(-1);
    expect(kit).toBeGreaterThan(bridge);
    expect(own).toBeGreaterThan(doc.indexOf("<script data-aura-kit>"));
    expect(doc.indexOf("connect-src 'none'")).toBeLessThan(bridge);
  });
  it("looks photos up on the main site unless the page is on a secure address", () => {
    expect(appKitTags("")).toContain("https://auramax.space/api/public/app-photo");
    expect(appKitTags("http://evil.example")).toContain("https://auramax.space/api/public/app-photo");
    expect(appKitTags("https://preview.example.app")).toContain("https://preview.example.app/api/public/app-photo");
    expect(appKitTags("https://x.app/\"><script>")).toContain("https://auramax.space/api/public/app-photo");
  });
  it("writes the kit into a downloaded app once, and never into an older app", () => {
    const file = standaloneApp(KIT_APP);
    expect(file).toContain("<script data-aura-kit>");
    expect(file.indexOf("<style data-aura-kit>")).toBeLessThan(file.indexOf(".mine{color:red}"));
    expect(standaloneApp(file)).toBe(file);
    expect(standaloneApp(OLD_APP)).toBe(OLD_APP);
  });
});

describe("app photos", () => {
  const ask = (query: string) => parsePhotoRequest(new URLSearchParams(query));
  it("bounds the subject, width and index", () => {
    expect(ask("q=masala%20dosa&w=300&n=2")).toEqual({ subject: "masala dosa", width: 480, index: 2 });
    expect(ask("q=x&w=99999&n=9999")).toEqual({ subject: "x", width: 1600, index: 49 });
    expect(ask("q=x&w=abc&n=-4")).toEqual({ subject: "x", width: 480, index: 0 });
    expect(ask("q=%3Cscript%3E")?.subject).toBe("script");
    expect(ask("q=" + "a".repeat(500))?.subject.length).toBe(120);
    expect(ask("q=%20%20")).toBeNull();
    expect(ask("w=200")).toBeNull();
  });
  it("refuses unsafe subjects in any casing, but not ordinary words that contain them", () => {
    expect(isUnsafeSubject("Nude portrait")).toBe(true);
    expect(isUnsafeSubject("PORNOGRAPHY")).toBe(true);
    expect(isUnsafeSubject("chicken breast curry")).toBe(false);
    expect(isUnsafeSubject("Essex countryside")).toBe(false);
    expect(isUnsafeSubject("sunset over the lake")).toBe(false);
  });
  it("keeps only real photographs from the hosts it searched", () => {
    const hosts = /^(upload|thumb)\.wikimedia\.org$/;
    const found = [
      { url: "https://upload.wikimedia.org/a/Dosa.jpg", title: "File:Dosa.jpg", mime: "image/jpeg", width: 1600, height: 1200 },
      { url: "https://upload.wikimedia.org/a/Dosa.jpg", title: "File:Dosa.jpg", mime: "image/jpeg", width: 1600, height: 1200 },
      { url: "https://evil.example/a.jpg", title: "File:Fine.jpg", mime: "image/jpeg", width: 1600, height: 1200 },
      { url: "http://upload.wikimedia.org/a/Plain.jpg", title: "File:Plain.jpg" },
      { url: "https://upload.wikimedia.org/a/Company_logo.jpg", title: "File:Company logo.jpg", mime: "image/jpeg", width: 1600, height: 1200 },
      { url: "https://upload.wikimedia.org/a/Chart.png", title: "File:Sales.png", mime: "image/png", width: 1600, height: 1200 },
      { url: "https://upload.wikimedia.org/a/Tiny.jpg", title: "File:Tiny.jpg", mime: "image/jpeg", width: 120, height: 90 },
      { url: "https://upload.wikimedia.org/a/Pano.jpg", title: "File:Pano.jpg", mime: "image/jpeg", width: 9000, height: 900 },
      { url: "https://upload.wikimedia.org/a/N.jpg", title: "File:Nude_study.jpg", mime: "image/jpeg", width: 1600, height: 1200 },
      { url: "not a url", title: "x" },
    ];
    expect(usablePhotos(found, hosts)).toEqual(["https://upload.wikimedia.org/a/Dosa.jpg"]);
  });
  it("draws the same text-free placeholder for the same subject", () => {
    expect(placeholderSvg("piano")).toBe(placeholderSvg("piano"));
    expect(placeholderSvg("piano")).not.toBe(placeholderSvg("violin"));
    expect(placeholderSvg('"><script>alert(1)</script>')).not.toContain("script");
    expect(placeholderSvg("piano")).not.toContain("<text");
  });
});
