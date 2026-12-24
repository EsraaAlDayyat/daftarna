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
  it("names the person instead of a pronoun (SPEC item 8)", () => {
    expect(t.owesMe("أمل")).toBe("لك عند أمل");
    expect(t.iOweThem("أمل")).toBe("عليك لـأمل");
    expect(t.hasApp("أمل")).toBe("التطبيق عند أمل ✓");
    expect(t.settleConfirm("أمل", "5 د.أ", true)).toContain("وصلك 5 د.أ من أمل؟");
  });
});

describe("dayStamp", () => {
  it("names an order by the day and date, digits in English", async () => {
    const { dayStamp } = await import("./i18n");
    expect(dayStamp(new Date(2026, 11, 15))).toBe("الثلاثاء 15/12");
    expect(STRINGS.jo.orderTitle(dayStamp(new Date(2026, 0, 2)))).toBe("طلب الجمعة 2/1");
  });
});

describe("budget words", () => {
  const t = STRINGS.jo;
  it("counts days and spends with the right form", () => {
    expect(t.budgetMonthLine(new Date(2026, 11, 17).getTime(), 14)).toBe("كانون الأول · باقي 14 يومًا");
    expect(t.budgetMonthLine(new Date(2026, 11, 29).getTime(), 2)).toContain("باقي يومان");
    expect(t.budgetMonthLine(new Date(2026, 11, 31).getTime(), 0)).toContain("آخر يوم");
    expect([1, 4, 12].map(t.spendsCount)).toEqual(["مصروف واحد", "4 مصاريف", "12 مصروفًا"]);
  });
});

describe("the in-app guide", () => {
  it("only names buttons and tabs that exist in the app", () => {
    const { guidePages, ...rest } = STRINGS.jo;
    const labels = new Set(Object.values(rest).filter((v) => typeof v === "string"));
    const quoted = Object.values(guidePages).flatMap((p) => p.steps).flatMap((x) => [...x.matchAll(/«([^»]+)»/g)].map((m) => m[1]));
    expect(quoted.length).toBeGreaterThan(0);
    expect(quoted.filter((q) => !labels.has(q))).toEqual([]);
  });
});
