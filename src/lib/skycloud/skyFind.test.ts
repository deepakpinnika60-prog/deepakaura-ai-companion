// How Sky Cloud finds a control from a few words, counts places, and says when the words fit more than one
// thing. Every case is a made-up screen; none of this is a run on Windows or with a real model.
import { describe, expect, it } from "vitest";
import { countingOrder, describeFound, findControl, findWords, type SkyFind } from "./skyFind";
import { SkyMarks, SKY_LIST_SHOWN, type SkyControl } from "./skyMarks";
import { isStop } from "./skyStop";

const screen = (raw: string) => { const m = new SkyMarks(); m.read(raw); return m.all(); };
const name = (r: SkyFind) => (r && "found" in r ? r.found.name : r ? `ambiguous: ${r.ambiguous.map((c) => c.name).join(" | ")}` : "nothing");

/** A chat app: a list of chats on the left, the open conversation on the right. */
const CHAT = screen([
  '"New chat" button 229,74', '"Search or start a new chat" box 125,129',
  '"Amma, see you at six, 10:30 PM" item 125,200', '"Ravi, ok, 9:12 AM" item 125,266', '"Office group, 3 unread messages" item 125,333', '"Ravi, second account, Monday" item 125,400',
  '"Search" button 937,37', '"Menu" button 968,37',
  '"Hello, are you coming" item 640,300', '"Yes, by six" item 700,470', '"Bring the keys" item 640,610',
  '"Type a message" box 604,927', '"" box 273,927', '"Send" button 945,927',
].join("; "));

describe("finding a control from a few words", () => {
  it("counts places among things of the kind that was meant, never by a word that happens to be in a name", () => {
    // The reported fault: "first chat" went to the search box, because its name has the word "chat" in it.
    for (const said of ["first chat", "the first chat", "1st chat", "open the first chat", "top chat", "first conversation", "first contact", "modati chat", "pehla chat", "First Chat."]) {
      expect(name(findControl(said, CHAT)), said).toBe("Amma, see you at six, 10:30 PM");
    }
    expect(name(findControl("second chat", CHAT))).toBe("Ravi, ok, 9:12 AM");
    expect(name(findControl("third chat", CHAT))).toBe("Office group, 3 unread messages");
    expect(name(findControl("last chat", CHAT))).toBe("Ravi, second account, Monday");
    expect(findControl("ninth chat", CHAT)).toBeNull();
  });
  it("counts in the list the model pointed at when there are several lists side by side", () => {
    expect(name(findControl("first message", CHAT, { near: { x: 0.65, y: 0.5 } }))).toBe("Hello, are you coming");
    expect(name(findControl("last message", CHAT, { near: { x: 0.65, y: 0.5 } }))).toBe("Bring the keys");
    expect(name(findControl("first chat", CHAT, { near: { x: 0.12, y: 0.9 } }))).toBe("Amma, see you at six, 10:30 PM");
    const told = findControl("second chat", CHAT);
    expect(told && "found" in told ? describeFound(told, told.found.id) : "").toMatch(/^\d+ "Ravi, ok, 9:12 AM" item: the second of 4 items in one of 2 lists/);
  });
  it("tells a button from a box that shares its word", () => {
    expect(name(findControl("Search button", CHAT))).toBe("Search");
    expect(name(findControl("search box", CHAT))).toBe("Search or start a new chat");
    expect(name(findControl("the search field", CHAT))).toBe("Search or start a new chat");
    expect(name(findControl("Search", CHAT))).toBe("Search");
    expect(name(findControl("new chat button", CHAT))).toBe("New chat");
    expect(name(findControl("message box", CHAT))).toBe("Type a message");
    expect(name(findControl("Send", CHAT))).toBe("Send");
    expect(name(findControl("send button", CHAT))).toBe("Send");
    expect(name(findControl("click the Menu", CHAT))).toBe("Menu");
    expect(name(findControl("Office group chat", CHAT))).toBe("Office group, 3 unread messages");
  });
  it("asks instead of guessing when the words fit several things equally", () => {
    expect(name(findControl("Ravi", CHAT))).toBe("ambiguous: Ravi, second account, Monday | Ravi, ok, 9:12 AM");
    // Where the model pointed settles it.
    expect(name(findControl("Ravi", CHAT, { near: { x: 0.125, y: 0.4 } }))).toBe("Ravi, second account, Monday");
    expect(name(findControl("Ravi second account", CHAT))).toBe("Ravi, second account, Monday");
  });
  it("finds nothing rather than something unrelated", () => {
    for (const said of ["Sita", "attach file button", "", "the", "emoji", "settings"]) expect(findControl(said, CHAT), said).toBeNull();
    expect(findControl("first chat", [])).toBeNull();
  });
  it("only ever types into a box", () => {
    expect(name(findControl("message", CHAT, { kinds: ["box"] }))).toBe("Type a message");
    expect(findControl("Send", CHAT, { kinds: ["box"] })).toBeNull();
    expect(findControl("Amma", CHAT, { kinds: ["box"] })).toBeNull();
  });
  it("reads words that are all in one name as that name, not as a place", () => {
    const form = screen('"First name" box 300,200; "Last name" box 300,260; "Email" box 300,320; "Last seen settings" button 300,500; "Next" button 300,600');
    expect(name(findControl("first name", form))).toBe("First name");
    expect(name(findControl("last name", form))).toBe("Last name");
    expect(name(findControl("last name box", form))).toBe("Last name");
    expect(name(findControl("first box", form))).toBe("First name");
    expect(name(findControl("last box", form))).toBe("Email");
    expect(name(findControl("second field", form))).toBe("Last name");
  });
  it("counts a grid row by row and a single list top to bottom", () => {
    const grid = screen(['"a.png" item 100,200', '"b.png" item 200,200', '"c.png" item 300,200', '"d.png" item 100,320', '"e.png" item 200,320', '"f.png" item 300,320'].join("; "));
    expect(["first file", "second file", "fourth file", "last file"].map((s) => name(findControl(s, grid)))).toEqual(["a.png", "b.png", "d.png", "f.png"]);
    const results = screen(['"Weather today" link 300,250', '"Weather radar" link 300,330', '"Weather news" link 300,410', '"Images" tab 150,120', '"News" tab 220,120', '"Maps" tab 290,120'].join("; "));
    expect(name(findControl("second link", results))).toBe("Weather radar");
    expect(name(findControl("second tab", results))).toBe("News");
    expect(name(findControl("last tab", results))).toBe("Maps");
    expect(countingOrder(results.filter((c) => c.kind === "tab")).lists).toBe(1);
  });
  it("prefers what is in a menu that is open on top", () => {
    const withMenu = screen('"Copy" menu 369,333 top; "Forward" menu 369,370 top; "Delete" menu 369,407 top; "Copy" button 900,80; "Forward" button 930,80; "Amma" item 125,200');
    const copy = findControl("Copy", withMenu);
    expect(copy && "found" in copy ? [copy.found.top, copy.found.y] : null).toEqual([true, 0.333]);
    expect(name(findControl("forward", withMenu))).toBe("Forward");
    expect(name(findControl("first option", withMenu))).toBe("Copy");
    expect(name(findControl("last menu item", withMenu))).toBe("Delete");
    const f = findControl("Forward", withMenu);
    expect(f && "found" in f ? describeFound(f, f.found.id) : "").toMatch(/in the open menu$/);
  });
  it("reads plurals, punctuation and other scripts as words", () => {
    expect(findWords("The Chats, please!")).toEqual(["the", "chat", "please"]);
    expect(findWords("Class boss")).toEqual(["class", "boss"]);
    expect(findWords("అమ్మ ఫోన్")).toEqual(["అమ్మ", "ఫోన్"]);
    const te = screen('"అమ్మ, రేపు వస్తాను" item 125,200; "నాన్న" item 125,266; "Search" box 125,120');
    expect(name(findControl("అమ్మ", te))).toBe("అమ్మ, రేపు వస్తాను");
    expect(name(findControl("రెండో chat", te))).toBe("నాన్న");
  });
});

describe("the list the model is shown", () => {
  it("marks what is in an open menu, puts it first, and keeps every control for finding by description", () => {
    const m = new SkyMarks();
    const many = Array.from({ length: 70 }, (_, i) => `"Row ${i + 1}" item 125,${100 + i * 12}`).join("; ");
    const shown = m.read(`${many}; "Copy" menu 400,300 top`);
    expect(shown.startsWith('71 "Copy" menu 400,300 (in open menu); 1 "Row 1" item 125,100')).toBe(true);
    expect(shown.split("; ").filter((r) => /^\d+ "/.test(r))).toHaveLength(SKY_LIST_SHOWN);
    expect(shown).toMatch(/; and 26 more on the screen: describe one in target to reach it$/);
    expect(m.all()).toHaveLength(71);
    // A control that was not shown is still reachable by what it is called or where it comes.
    expect(name(findControl("Row 68", m.all()))).toBe("Row 68");
    expect(name(findControl("last item", m.all()))).toBe("Row 70");
    expect(m.get(68)?.name).toBe("Row 68");
  });
  it("is unchanged for a short list with no menu", () => {
    const m = new SkyMarks();
    expect(m.read('"Save" button 100,200; "Name" box 300,200')).toBe('1 "Save" button 100,200; 2 "Name" box 300,200');
    expect((m.all() as SkyControl[]).every((c) => c.top === undefined)).toBe(true);
  });
});

describe("a spoken stop", () => {
  it("is the whole of what was said, in the languages spoken here", () => {
    for (const said of ["stop", "Stop!", "STOP.", "stop it", "stop stop", "stop, stop, stop", "ok stop", "Sky Cloud stop", "please stop", "stop please", "cancel", "never mind", "wait", "hold on", "aagu", "Aagu!", "aapu", "aapey", "chalu", "vaddu", "ఆగు", "ఆపు", "చాలు", "వద్దు", "arey aagu", "aagu ra", "ruko", "bas", "bas karo", "रुको", "बस", "ruko ruko", "hey aura stop"]) {
      expect(isStop(said), said).toBe(true);
    }
  });
  it("is not a request that merely starts with or contains such a word", () => {
    for (const said of ["stop the music", "stop the timer and open notes", "don't stop", "wait for the page to load then click", "cancel my meeting at five", "bus stop timings", "chalu cheyyi", "vaddu ani cheppu", "aapu chesi malli start chey", "enough space on the disk?", "", "   ", "stop stop go", "open whatsapp", "bas itna likh do", "ok", "please"]) {
      expect(isStop(said), said).toBe(false);
    }
  });
});
