// Matching receipt lines to what each person said they ordered ("شاورما وعصير").
// Used when the receipt reader didn't already say who had each item, and in the demo.

/** Lower-case, drop Arabic diacritics/tatweel, unify letter variants, drop "ال". */
export function normalizeWord(w: string): string {
  let s = w.toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}]/gu, "");
  if (s.startsWith("وال") && s.length > 4) s = s.slice(3);
  else if (s.startsWith("ال") && s.length > 3) s = s.slice(2);
  else if (s.startsWith("و") && s.length > 3) s = s.slice(1);
  return s;
}

const STOP = new Set(["و", "مع", "بدون", "زياده", "كبير", "صغير", "وسط", "واحد", "حبه", "and", "with", "the", "x"]);

export function words(text: string): string[] {
  return text.split(/[\s,،+/\-()×*]+/).map(normalizeWord).filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w));
}

/**
 * The member whose name the user typed by hand, e.g. "امل" for "أمل" or "أمل محمد".
 * Matches the full name, or the first name when one word is typed, after
 * normalizeWord on both sides. Returns undefined when nobody or more than one
 * person matches, so a guess is never made between two people.
 */
export function findMemberByName<T extends string>(typed: string, members: { id: T; name: string }[]): T | undefined {
  const parts = (s: string) => s.trim().split(/\s+/).map(normalizeWord).filter(Boolean);
  const tw = parts(typed);
  if (!tw.length) return undefined;
  const pick = (ok: (mw: string[]) => boolean) => {
    const hits = members.filter((m) => ok(parts(m.name)));
    return hits.length === 1 ? hits[0].id : undefined;
  };
  return pick((mw) => mw.join(" ") === tw.join(" ")) ?? (tw.length === 1 ? pick((mw) => mw[0] === tw[0]) : undefined);
}

/** Two words match when equal, or one starts with the other (شاورما / شاورمه, عصير / عصيرات). */
function close(a: string, b: string): boolean {
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s.length >= 3 && l.startsWith(s.slice(0, Math.max(3, s.length - 1)));
}

/**
 * For each item, the ids of the people whose order mentions it.
 * `orders` maps a person's id to what they wrote. Items nobody mentions get [].
 */
export function matchOrders(items: { id: string; name: string }[], orders: Record<string, string>): Record<string, string[]> {
  const people = Object.entries(orders).map(([id, text]) => ({ id, w: words(text) })).filter((p) => p.w.length);
  const out: Record<string, string[]> = {};
  for (const it of items) {
    const iw = words(it.name);
    out[it.id] = people.filter((p) => p.w.some((a) => iw.some((b) => close(a, b)))).map((p) => p.id);
  }
  return out;
}

/** The short ids sent to the receipt reader in place of phone numbers: p1, p2, … in order. */
export const readerIds = (people: string[]): string[] => people.map((_, i) => `p${i + 1}`);

/**
 * Who had each item of a bill read from an order: what the reader said, else our own word match.
 * `people` must be the list that `readerIds` was called with; `lines` is what each person wrote.
 */
export function eatersFromReceipt<P extends string>(
  receipt: { items: { id: string; name: string }[]; who: Record<string, string[]> },
  people: P[], lines: Record<string, string>,
): Record<string, P[]> {
  const byId = new Map(readerIds(people).map((id, i) => [id, people[i]]));
  const guess = matchOrders(receipt.items, Object.fromEntries(people.map((p) => [p, lines[p] ?? ""])));
  return Object.fromEntries(receipt.items.map((it) => {
    const said = (receipt.who[it.id] ?? []).map((id) => byId.get(id)).filter((p): p is P => !!p);
    return [it.id, said.length ? said : (guess[it.id] ?? []) as P[]];
  }));
}
