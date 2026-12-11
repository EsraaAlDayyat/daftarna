// Phone number normalization to E.164. Jordanian mobiles: +9627XXXXXXXX
export type Phone = string;

function toLatinDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Returns the number in E.164, or null if invalid.
 * Accepted Jordanian forms: 0791234567, 791234567, 00962791234567, +962 79 123 4567, 962791234567.
 * Other countries are accepted when prefixed with + or 00.
 */
export function normalizePhone(input: string): Phone | null {
  const raw = toLatinDigits(String(input ?? "")).trim();
  if (!raw) return null;
  const hasPlus = raw.startsWith("+");
  let d = raw.replace(/\D/g, "");
  let international = hasPlus;
  if (!hasPlus && d.startsWith("00")) { d = d.slice(2); international = true; }

  // Local (Jordanian) format
  if (!international) {
    if (d.startsWith("962")) d = d.slice(3);
    else if (d.startsWith("0")) d = d.slice(1);
    return /^7[789]\d{7}$/.test(d) ? `+962${d}` : null;
  }
  if (d.startsWith("962")) {
    let rest = d.slice(3);
    if (rest.startsWith("0")) rest = rest.slice(1); // "+962 079…" is a common typo
    return /^7[789]\d{7}$/.test(rest) ? `+962${rest}` : null;
  }
  return /^[1-9]\d{7,14}$/.test(d) ? `+${d}` : null;
}

/**
 * What goes back into the sign-in field, which already shows "+962" beside it: +962791234567 → "79 123 4567".
 * Other countries keep their full number. Before this, "تغيير الرقم" refilled the field with "+962…" next to the
 * "+962" label, so the code looked doubled.
 */
export function phoneInputValue(p: Phone): string {
  const m = /^\+962(7\d)(\d{3})(\d{4})$/.exec(p);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : p;
}

/** Display format: +962791234567 → 079 123 4567 */
/**
 * A friend added by name only, without a phone number. They live only in my
 * contacts; entries with them are visible to me alone and no messages go out.
 */
export function isLocalId(p: Phone): boolean {
  return p.startsWith("~");
}

export function newLocalId(): Phone {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "~";
  const r = crypto.getRandomValues(new Uint8Array(12));
  for (const b of r) s += a[b % a.length];
  return s;
}

export function displayPhone(p: Phone): string {
  if (isLocalId(p)) return "";
  const m = /^\+962(7\d)(\d{3})(\d{4})$/.exec(p);
  if (m) return `0${m[1]} ${m[2]} ${m[3]}`;
  return p;
}

/** wa.me link with a prefilled message. */
export function waLink(p: Phone, message: string): string {
  return `https://wa.me/${p.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

/** Opens a normal text message with the words filled in (Android and iPhone both read "?&body="). */
export function smsLink(p: Phone, message: string): string {
  return `sms:${p}?&body=${encodeURIComponent(message)}`;
}

/** Wrap left-to-right text (a phone number) in Unicode isolate marks so it
 *  keeps its order inside Arabic text. React Native's nested `writingDirection`
 *  does not isolate on Android: "078 007 6130" came out as "6130 007 078". */
export function ltrIsolate(s: string): string {
  return `⁦${s}⁩`;
}
