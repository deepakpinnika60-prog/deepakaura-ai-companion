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
    const words = Array.from({ length: 25 }, (_, i) => `"Word ${i + 1}" text 600,${100 + i * 20}`).join("; ");
    const shown = m.read(`${many}; ${words}; "Copy" menu 400,300 top`);
    expect(shown.startsWith('96 "Copy" menu 400,300 (in open menu); 1 "Row 1" item 125,100')).toBe(true);
    // Plain words on the page give way to controls: none of them is shown while controls are still waiting.
    expect(shown).not.toContain('" text ');
    expect(shown.split("; ").filter((r) => /^\d+ "/.test(r))).toHaveLength(SKY_LIST_SHOWN);
    expect(shown).toMatch(/; and 26 more on the screen \(25 of them plain words on the page that can still be pressed\): describe one in target to reach it$/);
    expect(m.all()).toHaveLength(96);
    expect(name(findControl("Word 7", m.all()))).toBe("Word 7");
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

// ── Things that share a name: a Remove under every product, a Join beside every meeting ──
const at = (r: SkyFind) => (r && "found" in r ? `${r.found.name} ${Math.round(r.found.x * 1000)},${Math.round(r.found.y * 1000)}` : r ? `ambiguous ${r.ambiguous.length}` : "nothing");
/** A shopping cart as a browser gives it: products are links, "Remove" is plain words under each. */
const CART_RAW = [
  '"Shopping Cart" text 200,150', '"Proceed to Buy" button 838,205',
  '"Blue cotton shirt, size M" link 286,199', '"Rs 799" text 179,233', '"Remove" text 174,298', '"Save for later" text 239,298',
  '"Wireless mouse, black" link 286,402', '"Rs 1,299" text 179,437', '"Remove" text 174,501', '"Save for later" text 239,501',
  '"Steel water bottle 1 litre" link 286,606', '"Rs 450" text 179,640', '"Remove" text 174,705', '"Save for later" text 239,705',
].join("; ");
const CART = screen(CART_RAW);
/** A shop's results as a grid of cards, each with the same button under it. */
const GRID = screen(['"Running shoes" link 200,400', '"Add to cart" button 200,480', '"Leather wallet" link 500,400', '"Add to cart" button 500,480', '"Desk lamp" link 800,400', '"Add to cart" button 800,480', '"Cart" link 950,40'].join("; "));
/** A day's meetings: the name, the time and the button all on one line, lines close together. */
const MEETINGS = screen(Array.from({ length: 5 }, (_, i) => `"${["Design review", "Budget call", "Team lunch", "Client demo", "Budget follow-up"][i]}" text 200,${300 + i * 19}; "${["10:00", "11:30", "13:00", "15:00", "16:30"][i]}" text 500,${300 + i * 19}; "Join" button 880,${300 + i * 19}; "Delete" button 940,${300 + i * 19}`).join("; "));
/** The chat app again, with the same small button on every row. */
const ROWS = screen(['"Amma, see you at six" item 125,200', '"More options" button 236,199', '"Ravi, ok" item 125,266', '"More options" button 236,265', '"Office group, 3 unread" item 125,333', '"More options" button 236,332', '"Ravi, second account" item 125,400', '"More options" button 236,399'].join("; "));
/** A form whose boxes have no names of their own: only the words beside them say what they are for. */
const FORM = screen(['"Create your account" text 500,200', '"Full name" text 300,300', '"" box 560,300', '"Email" text 300,360', '"" box 560,360', '"Phone" text 300,420', '"" box 560,420', '"Sign up" button 560,500'].join("; "));

describe("telling apart things that share a name", () => {
  it("does not choose between them by itself, and says what each one sits with", () => {
    const r = findControl("Remove", CART);
    expect(at(r)).toBe("ambiguous 3");
    expect(r && "ambiguous" in r ? r.ambiguous.map((c) => c.with?.[0]) : []).toEqual(["Blue cotton shirt, size M", "Wireless mouse, black", "Steel water bottle 1 litre"]);
    expect(at(findControl("Add to cart", GRID))).toBe("ambiguous 3");
    expect(at(findControl("Join", MEETINGS))).toBe("ambiguous 5");
    expect(at(findControl("More options", ROWS))).toBe("ambiguous 4");
  });
  it("takes the one that belongs to what was named, however that was said", () => {
    for (const by of ["wireless mouse", "Wireless mouse, black", "the mouse", "mouse", "Rs 1,299", "black wireless mouse"]) expect(at(findControl("Remove", CART, { by })), by).toBe("Remove 174,501");
    expect(at(findControl("remove button", CART, { by: "blue shirt" }))).toBe("Remove 174,298");
    expect(at(findControl("Save for later", CART, { by: "water bottle" }))).toBe("Save for later 239,705");
    expect(at(findControl("Add to cart", GRID, { by: "leather wallet" }))).toBe("Add to cart 500,480");
    expect(at(findControl("Add to cart", GRID, { by: "Desk lamp" }))).toBe("Add to cart 800,480");
    expect(at(findControl("More options", ROWS, { by: "Amma" }))).toBe("More options 236,199");
    expect(at(findControl("More options", ROWS, { by: "office group" }))).toBe("More options 236,332");
    expect(at(findControl("More options", ROWS, { by: "Ravi second account" }))).toBe("More options 236,399");
    // Lines 19 thousandths apart: the button on the meeting's own line, not the line above or below.
    expect(at(findControl("Join", MEETINGS, { by: "team lunch" }))).toBe("Join 880,338");
    expect(at(findControl("Join", MEETINGS, { by: "15:00" }))).toBe("Join 880,357");
    expect(at(findControl("Delete", MEETINGS, { by: "Design review" }))).toBe("Delete 940,300");
  });
  it("reads words left over after the thing's own name the same way", () => {
    for (const said of ["remove wireless mouse", "Remove the wireless mouse", "wireless mouse remove", "remove for wireless mouse", "Remove button of the wireless mouse", "remove mouse"]) expect(at(findControl(said, CART)), said).toBe("Remove 174,501");
    expect(at(findControl("remove steel water bottle", CART))).toBe("Remove 174,705");
    expect(at(findControl("add desk lamp to cart", GRID))).toBe("Add to cart 800,480");
    expect(at(findControl("join the budget call", MEETINGS))).toBe("Join 880,319");
    expect(at(findControl("more options amma", ROWS))).toBe("More options 236,199");
    // The product itself is still found by its own name.
    expect(at(findControl("wireless mouse", CART))).toBe("Wireless mouse, black 286,402");
    expect(at(findControl("desk lamp", GRID))).toBe("Desk lamp 800,400");
  });
  it("stays a question when the label does not settle it, and finds nothing that is not there", () => {
    expect(at(findControl("Remove", CART, { by: "laptop" }))).toBe("ambiguous 3");
    // Two chats called Ravi: "Ravi" does not say which row's button is meant.
    expect(at(findControl("More options", ROWS, { by: "Ravi" }))).toBe("ambiguous 4");
    // Two meetings begin with Budget.
    expect(at(findControl("Join", MEETINGS, { by: "budget" }))).toBe("ambiguous 5");
    expect(at(findControl("delete wireless mouse", CART))).toBe("nothing");
    // A word that is nowhere on the screen is not skipped over: no Remove here belongs to headphones.
    expect(at(findControl("remove headphones", CART))).toBe("nothing");
    expect(at(findControl("blue wireless mouse", CART))).toBe("nothing");
    // A label never reaches up to something above it: the cart link at the top is nobody's button.
    expect(at(findControl("Add to cart", GRID, { by: "Cart" }))).toBe("ambiguous 3");
  });
  it("finds a box with no name by the word beside it", () => {
    expect(at(findControl("box", FORM, { by: "Phone", kinds: ["box"] }))).toBe(" 560,420");
    expect(at(findControl("email box", FORM, { kinds: ["box"] }))).toBe(" 560,360");
    expect(at(findControl("full name field", FORM, { kinds: ["box"] }))).toBe(" 560,300");
    expect(at(findControl("box", FORM, { kinds: ["box"] }))).toBe("ambiguous 3");
  });
  it("shows the model what each repeat sits with, and nothing extra on names that are not repeated", () => {
    const m = new SkyMarks(), shown = m.read(CART_RAW);
    expect(shown).toContain('"Remove" text 174,501 (with "Wireless mouse, black", "Rs 1,299")');
    expect(shown).toContain('"Remove" text 174,298 (with "Blue cotton shirt, size M", "Rs 799")');
    expect(shown).toMatch(/"Proceed to Buy" button 838,205;/);
    expect(shown).toMatch(/"Wireless mouse, black" link 286,402;/);
    const form = new SkyMarks().read('"Full name" text 300,300; "" box 560,300; "Email" text 300,360; "" box 560,360');
    expect(form).toContain('"" box 560,360 (with "Email")');
    // Another row of the same list is a neighbour, not a label.
    const chats = new SkyMarks().read('"Amma" item 130,160; "Ravi" item 130,220; "Ravi" item 130,280');
    expect(chats).not.toContain("(with");
    expect(describeFound({ found: CART[8]!, score: 1, by: "Wireless mouse, black" }, 9)).toMatch(/the one that sits with "Wireless mouse, black"$/);
  });
});
