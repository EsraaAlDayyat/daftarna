// One locale for every number and date the app shows.
// Arabic words (month and day names) with Western digits: "85.750", "17 كانون الأول 2026".
// Decided by Esraa (docs/SPEC.md, design item 7). Inputs still accept Arabic-Indic digits.
export const LOCALE = "ar-JO-u-nu-latn";

/** A count or a percent with Western digits: num(3) → "3", num(1250) → "1,250". */
export const num = (n: number, opts?: Intl.NumberFormatOptions): string => n.toLocaleString(LOCALE, opts);
