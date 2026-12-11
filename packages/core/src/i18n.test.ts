import { describe, expect, it } from "vitest";
import { STRINGS } from "./i18n";

describe("the app's counted words use plural()", () => {
  const t = STRINGS.jo;
  it("open debts, days, people", () => {
    expect([1, 2, 3, 11].map(t.openCount)).toEqual(["دين واحد", "دينان", "3 ديون", "11 دينًا"]);
    expect([1, 2, 5, 14].map(t.daysAgo)).toEqual(["منذ يوم", "منذ يومين", "منذ 5 أيام", "منذ 14 يومًا"]);
    expect(t.people(2)).toBe("شخصان");
    expect(t.commentsCount(12)).toBe("12 تعليقًا");
  });
  it("uses Western digits everywhere (Esraa's decision, SPEC item 7)", () => {
    for (const d of Object.keys(STRINGS) as (keyof typeof STRINGS)[]) {
      const s = STRINGS[d];
      for (const [k, v] of Object.entries(s)) {
        let out = typeof v === "string" ? v : "";
        // Counted words take one number; others may expect a name, so skip any that throw
        if (typeof v === "function" && v.length === 1) try { out = String((v as (n: number) => unknown)(1250)); } catch { /* not a count */ }
        expect(out, `${d}.${k}`).not.toMatch(/[٠-٩۰-۹]/);
      }
    }
    expect(t.footer(2026)).toBe("دفترنا © 2026");
    expect(t.orderFilled(3, 5)).toBe("3 من 5 كتبوا طلباتهم");
  });
  it("names the person instead of a pronoun (SPEC item 8)", () => {
    expect(t.owesMe("أمل")).toBe("لك عند أمل");
    expect(t.iOweThem("أمل")).toBe("عليك لـأمل");
    expect(t.hasApp("أمل")).toBe("التطبيق عند أمل ✓");
    expect(t.settleConfirm("أمل", "5.000 د.أ", true)).toContain("وصلك 5.000 د.أ من أمل؟");
  });
});
