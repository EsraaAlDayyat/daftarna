import { balancesFor, groupOpenBalance, otherParty, paidStates, signedFor, type Txn } from "./ledger";
import type { Fils } from "./money";
import { displayPhone, isLocalId, type Phone } from "./phone";
import type { Contact, Group } from "./backend";

export interface Friend {
  phone: Phone;
  name: string;
  /** Positive = they owe me, negative = I owe them. */
  balance: Fils;
  lastAt: number | null;
  txns: Txn[];
  saved: boolean; // in my contacts
}

/** Friends list: saved contacts, people in my groups, and anyone I share an entry with. */
export function buildFriends(me: Phone, contacts: Contact[], txns: Txn[], groups: Group[] = []): Friend[] {
  const byPhone = new Map<Phone, Friend>();
  const nameFromTxns = new Map<Phone, string>();
  for (const t of txns) if (t.createdBy !== me && t.createdByName) nameFromTxns.set(t.createdBy, t.createdByName);
  // Name-only friends who were given a number are shown under that number instead
  const moved = new Set(contacts.filter((c) => c.movedTo).map((c) => c.phone));
  for (const c of contacts) {
    if (moved.has(c.phone)) continue;
    byPhone.set(c.phone, { phone: c.phone, name: c.name, balance: 0, lastAt: null, txns: [], saved: true });
  }
  for (const g of groups) {
    for (const p of g.members) {
      if (p === me || byPhone.has(p)) continue;
      byPhone.set(p, { phone: p, name: g.names[p] || displayPhone(p), balance: 0, lastAt: null, txns: [], saved: false });
    }
  }
  const bal = balancesFor(txns, me);
  for (const t of txns) {
    if (!t.parties.includes(me)) continue;
    const o = otherParty(t, me);
    if (moved.has(o)) continue;
    let f = byPhone.get(o);
    if (!f) {
      f = { phone: o, name: nameFromTxns.get(o) ?? displayPhone(o), balance: 0, lastAt: null, txns: [], saved: false };
      byPhone.set(o, f);
    }
    f.txns.push(t);
    f.lastAt = Math.max(f.lastAt ?? 0, t.createdAt);
  }
  for (const f of byPhone.values()) {
    f.balance = bal.get(f.phone) ?? 0;
    f.txns.sort((a, b) => b.createdAt - a.createdAt);
  }
  return [...byPhone.values()].sort(
    (a, b) => Math.abs(b.balance) - Math.abs(a.balance) || (b.lastAt ?? 0) - (a.lastAt ?? 0) || a.name.localeCompare(b.name, "ar"),
  );
}

export const balanceAfter = (txns: Txn[], me: Phone) => txns.reduce((s, t) => s + signedFor(t, me), 0);

/** Sum of my balances with the members of a group. Positive = they owe me. */
/** My balance inside one group: only what was recorded in it and isn't paid yet (not my whole balance with its members). */
export function groupBalance(g: Group, friends: Friend[], me: Phone, only?: Phone): Fils {
  return groupOpenBalance(friends.filter((f) => f.phone !== me).map((f) => f.txns), g.id, me, only);
}

/** A soft colour per person, stable across sessions. */
const AV_COLORS = [
  ["#c8f2dc", "#13774a"], ["#ffe0e6", "#b8304c"], ["#dbe8ff", "#2d55c4"], ["#ffe8c7", "#9a5300"],
  ["#eadcff", "#6a3fc9"], ["#d4f3f6", "#0f6f7a"], ["#fbe0f4", "#a1307f"], ["#e7f2c8", "#4f6b0d"],
];
export function avatarColors(key: string): { bg: string; fg: string } {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = AV_COLORS[h % AV_COLORS.length];
  return { bg, fg };
}

/** The two home totals: what others owe me and what I owe, summed per person after netting. */
export function friendTotals(friends: Friend[]): { owedToMe: Fils; iOwe: Fils } {
  let owedToMe = 0, iOwe = 0;
  for (const f of friends) {
    if (f.balance > 0) owedToMe += f.balance; else iOwe -= f.balance;
  }
  return { owedToMe, iOwe };
}

/** One debt with a friend that isn't paid yet. */
export interface OpenDebt { friend: Friend; txn: Txn; left: Fils; mine: boolean }

/** Debts with one friend not paid yet ("تم الدفع" or a settlement closes them), oldest first. */
export function openDebts(f: Friend, me: Phone): OpenDebt[] {
  const st = paidStates(f.txns);
  const out: OpenDebt[] = [];
  for (const t of f.txns) {
    const p = st.get(t.id);
    if (p && !p.done) out.push({ friend: f, txn: t, left: p.left, mine: signedFor(t, me) > 0 });
  }
  return out.sort((a, b) => a.txn.createdAt - b.txn.createdAt);
}

/**
 * The oldest unpaid debt someone owes me, for the home's gentle reminder.
 * Only friends with a number (a reminder needs somewhere to go) who still owe me overall.
 */
export function oldestOwedToMe(friends: Friend[], me: Phone): OpenDebt | null {
  let best: OpenDebt | null = null;
  for (const f of friends) {
    if (f.balance <= 0 || isLocalId(f.phone)) continue;
    const d = openDebts(f, me).find((x) => x.mine);
    if (d && (!best || d.txn.createdAt < best.txn.createdAt)) best = d;
  }
  return best;
}

/** What the newest debt they still owe me was for, for the reminder («من عشاء الخميس»). Empty if it has no note. */
export function lastOwedReason(f: Friend, me: Phone): string {
  const mine = openDebts(f, me).filter((d) => d.mine);
  return mine.length ? mine[mine.length - 1].txn.note.trim() : "";
}
