/**
 * Numbers for the controls on the screen. After every step the laptop lists what can be acted on, read
 * from Windows itself: "name" kind x,y. Here each control gets a number the model can act on with `mark`,
 * so a click goes to that exact control instead of to coordinates judged from a picture. A control keeps
 * its number for as long as it stays on the screen, and a number is never given to a different control,
 * so one remembered from an earlier list can only ever mean the same thing or nothing. Pure state.
 */
export type SkyControl = { id: number; name: string; kind: string; /** 0-1 of the screen. */ x: number; y: number; /** In a menu or popup that is open on top of the window. */ top?: boolean };

/** How many controls the model is shown at once. The app keeps the whole list and finds the rest by description. */
export const SKY_LIST_SHOWN = 45;

const ROW = /"([^"]*)"(?: ([a-z]+))? (\d{1,4}),(\d{1,4})( top)?/g;

export class SkyMarks {
  private ids = new Map<string, number>();
  private seq = 0;
  private shown = new Map<number, SkyControl>();

  /** Reads the laptop's list, numbers each control and returns the list as the model sees it. */
  read(raw: string | undefined): string {
    const rows: SkyControl[] = [], count = new Map<string, number>();
    for (const m of (raw ?? "").matchAll(ROW)) {
      const name = m[1] ?? "", kind = m[2] ?? "", gx = Number(m[3]), gy = Number(m[4]);
      if (!Number.isFinite(gx) || !Number.isFinite(gy) || gx > 1000 || gy > 1000) continue;
      // Two controls with the same name and kind are told apart by their order on the screen.
      const base = `${kind}|${name.toLowerCase()}`, nth = count.get(base) ?? 0;
      count.set(base, nth + 1);
      const key = `${base}|${nth}`;
      let id = this.ids.get(key);
      if (id === undefined) { id = ++this.seq; this.ids.set(key, id); }
      rows.push({ id, name, kind, x: gx / 1000, y: gy / 1000, ...(m[5] ? { top: true } : {}) });
    }
    this.shown = new Map(rows.map((r) => [r.id, r]));
    // What is in an open menu or popup comes first: it is on top, and it is what the next step is about.
    const order = [...rows.filter((r) => r.top), ...rows.filter((r) => !r.top)];
    const text = order.slice(0, SKY_LIST_SHOWN).map((r) => `${r.id} "${r.name}"${r.kind ? ` ${r.kind}` : ""} ${Math.round(r.x * 1000)},${Math.round(r.y * 1000)}${r.top ? " (in open menu)" : ""}`).join("; ");
    return order.length > SKY_LIST_SHOWN ? `${text}; and ${order.length - SKY_LIST_SHOWN} more on the screen: describe one in target to reach it` : text;
  }

  /** The control with this number in the newest list, if it is still on the screen. */
  get(id: number | undefined): SkyControl | undefined { return id === undefined ? undefined : this.shown.get(id); }
  /** Whether this number was ever given out: a known control that has gone, rather than a number made up. */
  known(id: number): boolean { return id >= 1 && id <= this.seq; }
  /** Every control on the screen, shown to the model or not. */
  all(): SkyControl[] { return [...this.shown.values()]; }
  get size() { return this.shown.size; }
  reset() { this.ids.clear(); this.shown.clear(); this.seq = 0; }
}
