// What happened in a group lately, and what became of each order. No web libraries: shared with Expo.
import { isDebtItem, paidStates, reversedIds, signedFor, type Txn } from "./ledger";
import type { Fils } from "./money";
import type { Phone } from "./phone";

export const DAY_MS = 24 * 60 * 60 * 1000;

export interface ActivityItem {
  key: string;
  note: string;
  at: number;
  /** What it means for me. Positive: others owe me; negative: I owe; 0: I'm not part of it. */
  mine: Fils;
  /** "debt": a bill, gift, outing or debt. "payment": money paid back or a settlement. */
  type: "debt" | "payment";
  byMe: boolean;
  byName: string;
  /** Cancelled with "شطب الدين". */
  struck: boolean;
  /** The group it was recorded in, if any. */
  groupId?: string;
}

/**
 * The latest operations recorded inside one group, newest first. Entries saved
 * together (one bill, one outing, one gift) show as one line.
 * With no group id: everything I'm part of, inside groups or not (the home screen's history).
 */
export function groupActivity(txns: Txn[], groupId: string | undefined, me: Phone, limit = 5): ActivityItem[] {
  const voided = reversedIds(txns);
  const byKey = new Map<string, ActivityItem>();
  for (const t of txns) {
    if ((groupId !== undefined && t.groupId !== groupId) || t.kind === "reversal") continue;
    // One save = one batch: same bill, or same author, time and note
    const key = t.billId ?? `${t.createdBy}|${t.createdAt}|${t.note}`;
    const cur = byKey.get(key);
    const v = signedFor(t, me);
    if (cur) {
      cur.mine += v;
      cur.struck = cur.struck && voided.has(t.id);
      continue;
    }
    byKey.set(key, {
      key,
      note: t.note,
      at: t.createdAt,
      mine: v,
      type: isDebtItem(t) ? "debt" : "payment",
      byMe: t.createdBy === me,
      byName: t.createdByName,
      struck: voided.has(t.id),
      ...(t.groupId ? { groupId: t.groupId } : {}),
    });
  }
  return [...byKey.values()].sort((a, b) => b.at - a.at).slice(0, limit);
}

/** Entries saved from an order: its bill has the order's id, and its entries' ids start with it. */
export function fromOrder(t: Txn, orderId: string): boolean {
  return t.billId === orderId || t.id.startsWith(`${orderId}-`);
}

export type OrderStatus =
  | { state: "waiting" }
  /** Split: what it came to for me (positive: others owe me). */
  | { state: "split"; mine: Fils; at: number };

/**
 * «بانتظار الفاتورة» while the order is open; «مقسّمة» once a bill or outing was
 * saved from it. Returns null for a closed order with nothing saved (it was removed).
 */
export function orderStatus(order: { id: string; status: "open" | "done" }, txns: Txn[], me: Phone): OrderStatus | null {
  const voided = reversedIds(txns);
  const made = txns.filter((t) => fromOrder(t, order.id) && !voided.has(t.id));
  if (made.length) return { state: "split", mine: made.reduce((s, t) => s + signedFor(t, me), 0), at: Math.max(...made.map((t) => t.createdAt)) };
  return order.status === "open" ? { state: "waiting" } : null;
}

/**
 * The same debt recorded twice, typically once by each person: same creditor
 * and debtor, same amount, within `windowMs` (48 hours). Returns the earlier
 * entry so the user can be asked whether it's the same one. Payments,
 * settlements and struck entries don't count.
 */
export function findDuplicateDebt(
  existing: Txn[],
  draft: { creditor: Phone; debtor: Phone; amount: Fils },
  now = Date.now(),
  windowMs = 2 * DAY_MS,
): Txn | null {
  const voided = reversedIds(existing);
  const hits = existing.filter((t) =>
    isDebtItem(t) && !voided.has(t.id)
    && t.creditor === draft.creditor && t.debtor === draft.debtor
    && t.amount === draft.amount
    && Math.abs(now - t.createdAt) <= windowMs,
  );
  if (!hits.length) return null;
  // Prefer one that isn't paid yet, then the most recent
  const st = paidStates(existing);
  hits.sort((a, b) => Number(st.get(a.id)?.done ?? false) - Number(st.get(b.id)?.done ?? false) || b.createdAt - a.createdAt);
  return hits[0];
}
