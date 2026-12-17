// Success metrics from SPEC.md ("ماذا نقيس"). Pure functions over data the app already stores:
// entries (txns) and each account's sign-up time. No tracking events, no third-party analytics,
// and the results are counts only: nothing here names or follows one person.
import { isDebtItem, reversedIds, signedFor, type Txn } from "./ledger";
import { isLocalId, type Phone } from "./phone";

export const DAY = 24 * 60 * 60 * 1000;
export const WEEK = 7 * DAY;
/** Jordan is UTC+3 all year (since 2022). Weeks start on Sunday, Amman time. */
const AMMAN = 3 * 60 * 60 * 1000;

export interface Member {
  phone: Phone;
  /** When the account was created (Firebase Auth), ms. */
  joinedAt: number;
}

/** Start of the Amman week (Sunday 00:00) that holds `t`. */
export function weekStart(t: number): number {
  const local = t + AMMAN;
  const day = Math.floor(local / DAY);
  const sunday = day - ((day + 4) % 7); // 1970-01-01 was a Thursday
  return sunday * DAY - AMMAN;
}

export interface DebtOutcome {
  debt: Txn;
  /** When it was fully paid, or null if still open. */
  settledAt: number | null;
}

/**
 * When each debt item between two people was paid. Same rule as `paidStates`:
 * paid when "تم الدفع" payments cover it, or when the account first comes back to zero after it.
 * `txns` = every entry between the same two people.
 */
export function debtOutcomes(txns: Txn[]): DebtOutcome[] {
  const voided = reversedIds(txns);
  const live = txns.filter((t) => !voided.has(t.id) && t.kind !== "reversal").sort((a, b) => a.createdAt - b.createdAt);
  if (!live.length) return [];
  const a = live[0].parties[0];

  const debts = live.filter(isDebtItem);
  const settledAt = new Map<string, number>();
  const paid = new Map<string, number>();
  let bal = 0;
  for (const t of live) {
    if (t.pays) {
      const p = (paid.get(t.pays) ?? 0) + t.amount;
      paid.set(t.pays, p);
      const d = debts.find((x) => x.id === t.pays);
      if (d && p >= d.amount && !settledAt.has(d.id)) settledAt.set(d.id, t.createdAt);
    }
    bal += signedFor(t, a);
    if (bal === 0) {
      for (const d of debts) if (d.createdAt <= t.createdAt && !settledAt.has(d.id)) settledAt.set(d.id, t.createdAt);
    }
  }
  return debts.map((debt) => ({ debt, settledAt: settledAt.get(debt.id) ?? null }));
}

/** Groups entries by the two people they're between. */
export function byPair(txns: Txn[]): Txn[][] {
  const m = new Map<string, Txn[]>();
  for (const t of txns) {
    const k = [...t.parties].sort().join("|");
    const list = m.get(k);
    if (list) list.push(t); else m.set(k, [t]);
  }
  return [...m.values()];
}

/** A count out of a group of people. */
export interface Rate { count: number; of: number }

export interface WeekReport {
  /** Sunday 00:00 Amman, ms. */
  week: number;
  /** North Star: debts paid this week within 30 days of being recorded. */
  settled30: number;
  /** Adoption: of those who joined this week, who recorded a first debt within 24 hours. */
  adoption: Rate;
  /** Growth: of those who joined this week, who had a debt recorded with them before joining (a message reached them first). */
  growth: Rate;
  /** Retention: of those who joined this week, who recorded a debt in their second week. null until that week is over. */
  retention: Rate | null;
}

/** The four SPEC metrics for each of the `weeks` weeks up to and including the one holding `now`, oldest first. */
export function weeklyMetrics(txns: Txn[], members: Member[], now: number, weeks = 8): WeekReport[] {
  const current = weekStart(now);
  const starts = Array.from({ length: weeks }, (_, i) => current - (weeks - 1 - i) * WEEK);

  const settledTimes: number[] = [];
  for (const pair of byPair(txns)) {
    for (const o of debtOutcomes(pair)) {
      if (o.settledAt !== null && o.settledAt - o.debt.createdAt <= 30 * DAY) settledTimes.push(o.settledAt);
    }
  }

  // Debts each person recorded themselves, oldest first; and the first entry anyone recorded with them.
  const voided = reversedIds(txns);
  const recorded = new Map<Phone, number[]>();
  const firstReached = new Map<Phone, number>();
  for (const t of txns) {
    if (voided.has(t.id) || t.kind === "reversal") continue;
    if (isDebtItem(t)) {
      const list = recorded.get(t.createdBy);
      if (list) list.push(t.createdAt); else recorded.set(t.createdBy, [t.createdAt]);
    }
    for (const p of t.parties) {
      if (p === t.createdBy || isLocalId(p)) continue;
      const f = firstReached.get(p);
      if (f === undefined || t.createdAt < f) firstReached.set(p, t.createdAt);
    }
  }
  const recordedBetween = (p: Phone, from: number, to: number) => (recorded.get(p) ?? []).some((at) => at >= from && at < to);

  return starts.map((week) => {
    const end = week + WEEK;
    const cohort = members.filter((m) => m.joinedAt >= week && m.joinedAt < end);
    const n = cohort.length;
    const count = (f: (m: Member) => boolean) => cohort.filter(f).length;
    return {
      week,
      settled30: settledTimes.filter((at) => at >= week && at < end).length,
      adoption: { count: count((m) => recordedBetween(m.phone, m.joinedAt, m.joinedAt + DAY)), of: n },
      growth: { count: count((m) => (firstReached.get(m.phone) ?? Infinity) < m.joinedAt), of: n },
      // Second week = days 7–14 after joining; known only once the last joiner's second week is over.
      retention: end + WEEK > now ? null : { count: count((m) => recordedBetween(m.phone, m.joinedAt + WEEK, m.joinedAt + 2 * WEEK)), of: n },
    };
  });
}
