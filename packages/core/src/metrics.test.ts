import { describe, expect, it } from "vitest";
import { makeTxn, manualTxn, paymentFor, reversalOf, settlementFor } from "./ledger";
import { DAY, WEEK, debtOutcomes, weekStart, weeklyMetrics } from "./metrics";

const ME = "+962791111111", A = "+962782222222", B = "+962773333333", LOCAL = "~abc123";
// Sunday 2026-12-06 00:00 in Amman (21:00 UTC the day before)
const SUN = Date.UTC(2026, 11, 5, 21);

const lend = (id: string, at: number, from = ME, to = A, amount = 1000) =>
  makeTxn(manualTxn("iLentHim", from, to, amount, id, "x"), id, at);

describe("weekStart (Amman weeks start on Sunday)", () => {
  it("maps any moment of the week to its Sunday 00:00, Amman time", () => {
    expect(weekStart(SUN)).toBe(SUN);
    expect(weekStart(SUN + 3 * DAY + 5000)).toBe(SUN);
    expect(weekStart(SUN - 1)).toBe(SUN - WEEK);
    // Saturday 22:30 UTC is already Sunday 01:30 in Amman
    expect(weekStart(Date.UTC(2026, 11, 12, 22, 30))).toBe(SUN + WEEK);
  });
});

describe("debtOutcomes (when each debt was paid)", () => {
  it("dates a debt by the payment that covers it, and leaves an unpaid one open", () => {
    const a = lend("a", 1), b = lend("b", 2);
    const half = makeTxn(paymentFor(a, 400, ME, "x"), "p1", 10);
    const rest = makeTxn(paymentFor(a, 600, ME, "x"), "p2", 20);
    const out = debtOutcomes([a, b, half, rest]);
    expect(out).toEqual([{ debt: a, settledAt: 20 }, { debt: b, settledAt: null }]);
  });

  it("counts a settlement back to zero as paying everything before it", () => {
    const a = lend("a", 1), b = lend("b", 2);
    const s = makeTxn(settlementFor(2000, ME, A, "x")!, "s", 30);
    expect(debtOutcomes([a, b, s]).map((o) => o.settledAt)).toEqual([30, 30]);
  });

  it("skips a cancelled debt", () => {
    const a = lend("a", 1);
    const r = makeTxn(reversalOf(a, ME, "x"), "r", 2);
    expect(debtOutcomes([a, r])).toEqual([]);
  });
});

describe("weeklyMetrics (SPEC success metrics)", () => {
  const now = SUN + WEEK + 2 * DAY; // Tuesday of the second week

  it("North Star: counts debts paid within 30 days, in the week they were paid", () => {
    const fast = lend("fast", SUN - 3 * DAY);
    const slow = lend("slow", SUN - 40 * DAY, ME, B);
    const txns = [
      fast, makeTxn(paymentFor(fast, 1000, A, "x"), "p1", SUN + DAY),
      slow, makeTxn(paymentFor(slow, 1000, B, "x"), "p2", SUN + 2 * DAY),
    ];
    const [w1, w2] = weeklyMetrics(txns, [], now, 2);
    expect(w1.week).toBe(SUN);
    expect(w1.settled30).toBe(1);
    expect(w2.settled30).toBe(0);
  });

  it("Adoption: a first debt within 24 hours of joining", () => {
    const members = [{ phone: A, joinedAt: SUN + DAY }, { phone: B, joinedAt: SUN + DAY }];
    const txns = [lend("a", SUN + DAY + 2 * 3600_000, A, ME), lend("b", SUN + 3 * DAY, B, ME)];
    expect(weeklyMetrics(txns, members, now, 2)[0].adoption).toEqual({ count: 1, of: 2 });
  });

  it("Growth: someone recorded a debt with them before they joined (not a name-only friend)", () => {
    const members = [{ phone: A, joinedAt: SUN + 2 * DAY }, { phone: B, joinedAt: SUN + 2 * DAY }];
    const txns = [
      lend("before", SUN + DAY, ME, A),
      lend("after", SUN + 3 * DAY, ME, B),
      lend("local", SUN, ME, LOCAL),
    ];
    expect(weeklyMetrics(txns, members, now, 2)[0].growth).toEqual({ count: 1, of: 2 });
  });

  it("Retention: a debt recorded in the second week, known only once that week is over", () => {
    const members = [{ phone: A, joinedAt: SUN }, { phone: B, joinedAt: SUN }];
    const txns = [lend("w2", SUN + WEEK + DAY, A, ME), lend("w1", SUN + DAY, B, ME)];
    expect(weeklyMetrics(txns, members, now, 2)[0].retention).toBeNull();
    const later = SUN + 3 * WEEK;
    const report = weeklyMetrics(txns, members, later, 4);
    expect(report[0].week).toBe(SUN);
    expect(report[0].retention).toEqual({ count: 1, of: 2 });
  });
});
