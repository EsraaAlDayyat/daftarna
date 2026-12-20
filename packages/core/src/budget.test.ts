import { describe, expect, it } from "vitest";
import { makeTxn, manualTxn, paymentFor } from "./ledger";
import {
  allocation, allocatedTo, maxCategoryAmount, isSpendable, setupCategories, barState, repaidLookup, budgetMonth, categoryMonth, coverMove, coverOptions, daysLeft, monthKey, prevMonth, prevMonthStart,
  quickSpends, reorder, rolledToSavings, salaryMonth, spendCost,
  type Category, type Move, type Salary, type Spend,
} from "./budget";

const SARA = "+962791111111", AHMAD = "+962782222222";
const DEC = new Date(2026, 11, 10).getTime();
const NOV = new Date(2026, 10, 20).getTime();
const M = monthKey(DEC);

const salary = (id: string, owner: string, amount: number, extra: Partial<Salary> = {}): Salary =>
  ({ id, name: id, owner, amount, payDay: 25, rollToSavings: false, createdAt: 0, ...extra });
const cat = (id: string, salaryId: string, amount: number, kind: Category["kind"] = "variable", order = 0): Category =>
  ({ id, salaryId, name: id, amount, kind, order });
let n = 0;
const spend = (categoryId: string, amount: number, at = DEC, by = SARA, extra: Partial<Spend> = {}): Spend =>
  ({ id: `s${++n}`, categoryId, amount, note: "", by, byName: "", at, ...extra });

describe("months", () => {
  it("keys and steps back across a year", () => {
    expect(M).toBe("2026-12");
    expect(prevMonth("2026-01")).toBe("2025-12");
    expect(new Date(prevMonthStart(DEC)).getMonth()).toBe(10);
    expect(daysLeft(new Date(2026, 11, 17).getTime())).toBe(14);
  });
});

describe("rule 1: left = plan − this month's spends", () => {
  it("counts only this month, in exact fils", () => {
    const c = cat("coffee", "a", 30_000);
    const r = categoryMonth(c, [spend("coffee", 2_500), spend("coffee", 15_250), spend("coffee", 9_000, NOV)], [], M);
    expect(r.spent).toBe(17_750);
    expect(r.left).toBe(12_250);
    expect(r.state).toBe("ok");
  });

  it("unallocated = salary − its categories, and shows when negative", () => {
    const s = salary("a", AHMAD, 500_000);
    const m = salaryMonth(s, [cat("x", "a", 200_000), cat("y", "a", 170_000), cat("z", "b", 99_000)], [], [], M);
    expect(m.allocated).toBe(370_000);
    expect(m.unallocated).toBe(130_000);
    const over = salaryMonth(salary("a", AHMAD, 100_000), [cat("x", "a", 150_000)], [], [], M);
    expect(over.unallocated).toBe(-50_000);
  });

  it("adds up the household across salaries", () => {
    const b = budgetMonth(
      [salary("a", AHMAD, 500_000), salary("b", SARA, 650_000)],
      [cat("x", "a", 80_000), cat("y", "b", 100_000)],
      [spend("x", 85_000), spend("y", 40_000)], [], M,
    );
    expect(b.income).toBe(1_150_000);
    expect(b.spent).toBe(125_000);
    expect(b.left).toBe(1_025_000);
  });
});

describe("rule 2: overspending", () => {
  const s = salary("a", AHMAD, 500_000);
  const cats = [cat("outings", "a", 80_000), cat("coffee", "a", 30_000), cat("rent", "a", 200_000, "fixed")];
  const spends = [spend("outings", 85_000), spend("coffee", 10_000)];

  it("marks the bar: ok, near the limit, over", () => {
    expect(barState(100_000, 79_999)).toBe("ok");
    expect(barState(100_000, 80_000)).toBe("near");
    expect(barState(100_000, 100_000)).toBe("near");
    expect(barState(100_000, 100_001)).toBe("over");
    // A fixed bill paid in full isn't a warning
    expect(categoryMonth(cats[2], [spend("rent", 200_000)], [], M).state).toBe("ok");
    expect(categoryMonth(cats[2], [spend("rent", 200_001)], [], M).state).toBe("over");
    const r = categoryMonth(cats[0], spends, [], M);
    expect(r).toMatchObject({ left: -5_000, state: "over", share: 1 });
  });

  it("offers the unallocated part, then variable categories with money left, never fixed ones", () => {
    const m = salaryMonth(s, cats, spends, [], M);
    expect(coverOptions(m, "outings")).toEqual([
      { from: null, available: 190_000 },
      { from: "coffee", available: 20_000 },
    ]);
  });

  it("a cover from unallocated lifts the limit for this month only", () => {
    const opt = coverOptions(salaryMonth(s, cats, spends, [], M), "outings")[0];
    const mv = coverMove(opt, "outings", 5_000, M)!;
    const moves: Move[] = [{ ...mv, id: "m1", by: AHMAD }];
    const now = salaryMonth(s, cats, spends, moves, M);
    expect(now.categories[0]).toMatchObject({ limit: 85_000, left: 0, state: "near" });
    expect(now.unallocated).toBe(185_000);
    // Next month starts from the plan again
    expect(salaryMonth(s, cats, [], moves, "2027-01").categories[0].limit).toBe(80_000);
  });

  it("a cover from another category moves the money between them", () => {
    const moves: Move[] = [{ id: "m1", month: M, from: "coffee", to: "outings", amount: 5_000, by: AHMAD }];
    const m = salaryMonth(s, cats, spends, moves, M);
    // Rent is fixed: taken off whole, so nothing is left in it
    expect(m.categories.map((c) => c.left)).toEqual([0, 15_000, 0]);
    expect(m.unallocated).toBe(190_000);
  });

  it("never moves more than the source has", () => {
    expect(coverMove({ from: "coffee", available: 3_000 }, "outings", 5_000, M)?.amount).toBe(3_000);
    expect(coverMove({ from: "coffee", available: 0 }, "outings", 5_000, M)).toBeNull();
  });
});

describe("rule 3: leftovers go to savings", () => {
  const cats = [cat("food", "a", 100_000), cat("fun", "a", 50_000), cat("rent", "a", 200_000, "fixed"), cat("save", "a", 0, "savings")];
  const spends = [spend("food", 60_000), spend("fun", 70_000), spend("rent", 150_000)];

  it("sends the positive leftovers of variable categories", () => {
    const m = salaryMonth(salary("a", AHMAD, 500_000, { rollToSavings: true }), cats, spends, [], M);
    expect(rolledToSavings(m)).toBe(40_000);
  });

  it("sends nothing when off, or when there's no savings category", () => {
    expect(rolledToSavings(salaryMonth(salary("a", AHMAD, 500_000), cats, spends, [], M))).toBe(0);
    expect(rolledToSavings(salaryMonth(salary("a", AHMAD, 500_000, { rollToSavings: true }), cats.slice(0, 3), spends, [], M))).toBe(0);
  });
});

describe("rule 4: part of a spend as a debt", () => {
  it("costs the whole amount until the friend pays, then gives back what they paid", () => {
    const s = spend("food", 30_000, DEC, SARA, { debtTxnId: "t1", debtAmount: 12_000 });
    expect(spendCost(s)).toBe(30_000);
    expect(spendCost(s, () => 5_000)).toBe(25_000);
    expect(spendCost(s, () => 12_000)).toBe(18_000);
    // Never gives back more than the debt part
    expect(spendCost(s, () => 50_000)).toBe(18_000);
  });
});

describe("rule 4 with the ledger", () => {
  it("reads what a friend paid back of the debt", () => {
    const debt = makeTxn(manualTxn("iLentHim", SARA, AHMAD, 12_000, "عشاء", "سارة"), "t1", 1);
    const part = makeTxn(paymentFor(debt, 5_000, SARA, "سارة"), "t2", 2);
    expect(repaidLookup([[debt]])("t1")).toBe(0);
    expect(repaidLookup([[debt, part]])("t1")).toBe(5_000);
    const rest = makeTxn(paymentFor(debt, 7_000, SARA, "سارة"), "t3", 3);
    expect(repaidLookup([[debt, part, rest]])("t1")).toBe(12_000);
    expect(repaidLookup([])("nope")).toBe(0);
  });
});

describe("rule 5: quick repeat", () => {
  it("my last three different spends, newest first, of categories that still exist", () => {
    const cats = [cat("coffee", "a", 0), cat("bus", "a", 0), cat("food", "a", 0)];
    const t = (h: number) => DEC + h * 3_600_000;
    const list = [
      spend("coffee", 2_500, t(5)), spend("coffee", 2_500, t(4)), spend("bus", 750, t(3)),
      spend("food", 10_000, t(2), AHMAD), spend("gone", 1_000, t(1)), spend("food", 10_000, t(0)), spend("bus", 500, t(-1)),
    ];
    expect(quickSpends(list, SARA, cats).map((q) => [q.categoryId, q.amount])).toEqual([
      ["coffee", 2_500], ["bus", 750], ["food", 10_000],
    ]);
  });
});

describe("order", () => {
  it("swaps a category with its neighbour inside the salary", () => {
    const cats = [cat("a1", "a", 0, "variable", 0), cat("a2", "a", 0, "variable", 1), cat("b1", "b", 0, "variable", 0)];
    expect(reorder(cats, "a2", -1)).toEqual([{ id: "a2", order: 0 }, { id: "a1", order: 1 }]);
    expect(reorder(cats, "a1", -1)).toEqual([]);
  });
});

describe("salary allocation", () => {
  it("uses the amount being typed, so 1200 with 845 in categories leaves 355", () => {
    expect(allocation(1_200_000, 845_000)).toEqual({ free: 355_000, share: 845 / 1200, over: false });
    expect(allocation(650_000, 845_000)).toEqual({ free: -195_000, share: 1, over: true });
    expect(allocation(0, 0)).toEqual({ free: 0, share: 0, over: false });
  });
});

describe("one-screen start", () => {
  it("keeps the picked categories in order, without blanks or repeats", () => {
    const out = setupCategories("s1", [
      { name: " إيجار ", amount: 250_000, kind: "fixed" },
      { name: "", amount: 5_000, kind: "variable" },
      { name: "قهوة", amount: 30_000, kind: "variable" },
      { name: "قهوة", amount: 10_000, kind: "variable" },
      { name: "توفير", amount: -1, kind: "savings" },
    ], 2);
    expect(out).toEqual([
      { salaryId: "s1", name: "إيجار", amount: 250_000, kind: "fixed", order: 2 },
      { salaryId: "s1", name: "قهوة", amount: 30_000, kind: "variable", order: 3 },
      { salaryId: "s1", name: "توفير", amount: 0, kind: "savings", order: 4 },
    ]);
  });
});

describe("fixed categories (جمعية، إيجار)", () => {
  const s = salary("a", SARA, 500_000);
  const cats = [cat("coffee", "a", 100_000), cat("jamiya", "a", 150_000, "fixed")];

  it("take their whole amount off the salary on the first day, with nothing left in them", () => {
    const m = salaryMonth(s, cats, [spend("coffee", 20_000)], [], M);
    expect(m.categories[1]).toMatchObject({ spent: 150_000, left: 0, state: "ok", share: 1 });
    expect(m.spent).toBe(170_000);
    expect(m.left).toBe(330_000);
    // The unallocated part doesn't change: both categories were already planned
    expect(m.unallocated).toBe(250_000);
  });

  it("don't count old spends twice, but still show when they went over", () => {
    expect(categoryMonth(cats[1], [spend("jamiya", 150_000)], [], M)).toMatchObject({ spent: 150_000, left: 0, state: "ok" });
    expect(categoryMonth(cats[1], [spend("jamiya", 160_000)], [], M)).toMatchObject({ spent: 160_000, left: -10_000, state: "over" });
  });

  it("aren't spendable and never come up as a quick spend", () => {
    expect(isSpendable(cats[0])).toBe(true);
    expect(isSpendable(cats[1])).toBe(false);
    expect(isSpendable({ kind: "savings" })).toBe(true);
    const q = quickSpends([spend("jamiya", 150_000, DEC + 2), spend("coffee", 1_500, DEC + 1)], SARA, cats);
    expect(q.map((x) => x.categoryId)).toEqual(["coffee"]);
  });
});

describe("blocking categories over the salary", () => {
  const cats = [
    { id: "a", salaryId: "s1", amount: 300_000 },
    { id: "b", salaryId: "s1", amount: 200_000 },
    { id: "c", salaryId: "s2", amount: 900_000 },
  ];
  it("sums one salary's categories, leaving out the one being edited", () => {
    expect(allocatedTo(cats, "s1")).toBe(500_000);
    expect(allocatedTo(cats, "s1", "a")).toBe(200_000);
    expect(allocatedTo(cats, "s3")).toBe(0);
  });
  it("gives what is left of the salary, never below zero", () => {
    expect(maxCategoryAmount(600_000, cats, "s1")).toBe(100_000);
    expect(maxCategoryAmount(600_000, cats, "s1", "a")).toBe(400_000);
    expect(maxCategoryAmount(400_000, cats, "s1")).toBe(0);
  });
});
