import { describe, expect, it } from "vitest";
import { STRINGS } from "./i18n";

describe("the app's counted words use plural()", () => {
  const t = STRINGS.jo;
  it("open debts, days, people", () => {
    expect([1, 2, 3, 11].map(t.openCount)).toEqual(["دين واحد", "دينان", "٣ ديون", "١١ دينًا"]);
    expect([1, 2, 5, 14].map(t.daysAgo)).toEqual(["منذ يوم", "منذ يومين", "منذ ٥ أيام", "منذ ١٤ يومًا"]);
    expect(t.people(2)).toBe("شخصان");
    expect(t.commentsCount(12)).toBe("١٢ تعليقًا");
  });
  it("names the person instead of a pronoun (SPEC item 8)", () => {
    expect(t.owesMe("أمل")).toBe("لك عند أمل");
    expect(t.iOweThem("أمل")).toBe("عليك لـأمل");
    expect(t.hasApp("أمل")).toBe("التطبيق عند أمل ✓");
    expect(t.settleConfirm("أمل", "٥ د.أ", true)).toContain("وصلك ٥ د.أ من أمل؟");
  });
});

describe("dayStamp", () => {
  it("names an order by the day and date, digits in English", async () => {
    const { dayStamp } = await import("./i18n");
    expect(dayStamp(new Date(2026, 11, 15))).toBe("الثلاثاء 15/12");
    expect(STRINGS.jo.orderTitle(dayStamp(new Date(2026, 0, 2)))).toBe("طلب الجمعة 2/1");
  });
});
