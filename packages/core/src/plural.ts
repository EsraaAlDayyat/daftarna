// Arabic number agreement (العدد والمعدود), shared by every text that counts something.

/**
 * The forms of one counted word. `{n}` is replaced by the number.
 * - one: ١ («دين واحد»)
 * - two: ٢ («دينان»)
 * - few: ٣ إلى ١٠ («٣ ديون»)
 * - many: ١١ فأكثر («١١ دينًا»)
 * - other: 0, 100, 101, 102… where Arabic uses the singular («١٠٠ دين»); falls back to `many`.
 */
export interface PluralForms {
  one: string;
  two: string;
  few: string;
  many: string;
  other?: string;
}

export type PluralKey = keyof PluralForms;

/** Which form a count takes. Follows the Arabic rule on the last two digits (CLDR "ar"). */
export function pluralKey(n: number): PluralKey {
  const a = Math.abs(Math.trunc(n));
  if (a === 1) return "one";
  if (a === 2) return "two";
  const r = a % 100;
  if (r >= 3 && r <= 10) return "few";
  if (r >= 11 && r <= 99) return "many";
  return "other";
}

const arNum = (n: number) => n.toLocaleString("ar-JO");

/** `plural(3, { one: "دين واحد", two: "دينان", few: "{n} ديون", many: "{n} دينًا" })` → «٣ ديون». */
export function plural(n: number, f: PluralForms, fmt: (n: number) => string = arNum): string {
  const k = pluralKey(n);
  const form = k === "other" ? (f.other ?? f.many) : f[k];
  return form.replace("{n}", fmt(n));
}
