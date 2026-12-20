// Monthly budget (docs/SPEC.md, "الميزانية الشهرية"). Pure money math in integer fils, no storage.
// A budget is shared by a household. Each salary has its own categories; each category belongs to
// one salary. Categories aren't copied each month: the month of a spend is read from its date.
import { paidStates, type Txn } from "./ledger";
import type { Fils } from "./money";
import type { Phone } from "./phone";

export type CategoryKind = "fixed" | "variable" | "savings";

/**
 * A fixed category (rent, a جمعية) is taken off the salary once a month, whole, and nobody
 * spends from it. Variable and savings categories are spent from and show what's left.
 */
export const isSpendable = (c: Pick<Category, "kind">) => c.kind !== "fixed";

export interface Budget {
  id: string;
  name: string;
  members: Phone[];
  /** Display name of each member, as they or the owner wrote it. */
  names: Record<Phone, string>;
  owner: Phone;
  createdAt: number;
}

export interface Salary {
  id: string;
  name: string;
  /** Only they change its amount and categories. */
  owner: Phone;
  amount: Fils;
  /** Day of the month it comes in (1–31). */
  payDay: number;
  /** At the end of the month, what's left in variable categories goes to the savings category. */
  rollToSavings: boolean;
  createdAt: number;
}

export interface Category {
  id: string;
  salaryId: string;
  name: string;
  /** Monthly amount. */
  amount: Fils;
  kind: CategoryKind;
  /** Position inside its salary (most important first). */
  order: number;
}

export interface Spend {
  id: string;
  categoryId: string;
  amount: Fils;
  note: string;
  by: Phone;
  byName: string;
  /** When it was spent (ms). Decides the month. */
  at: number;
  /** Part of it turned into a debt on a friend: that debt's id and amount. */
  debtTxnId?: string;
  debtAmount?: Fils;
}

/**
 * Moving money into an overspent category for one month only, so next month starts from the
 * plan again. `from` is another category of the same salary, or null for the unallocated part.
 */
export interface Move {
  id: string;
  month: MonthKey;
  from: string | null;
  to: string;
  amount: Fils;
  by: Phone;
}

export type NewSalary = Omit<Salary, "id" | "createdAt" | "owner">;
export type NewCategory = Omit<Category, "id">;
export type NewSpend = Omit<Spend, "id" | "by" | "byName">;
export type NewMove = Omit<Move, "id" | "by">;

/** "2026-12": a calendar month in the phone's time zone. */
export type MonthKey = string;

export function monthKey(ms: number): MonthKey {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** First moment of the month before `ms` (spends older than that aren't loaded). */
export function prevMonthStart(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
}

export function prevMonth(m: MonthKey): MonthKey {
  const [y, mo] = m.split("-").map(Number);
  return monthKey(new Date(y, mo - 2, 1).getTime());
}

/** Days left after today: 14 on 17 December (the 18th to the 31st). */
export function daysLeft(ms: number): number {
  const d = new Date(ms);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return last - d.getDate();
}

/**
 * What a spend costs the category: its amount, less whatever a friend has paid back of the part
 * turned into a debt (`repaid` reads the debt's paid amount from the ledger).
 */
export function spendCost(s: Spend, repaid: (txnId: string) => Fils = () => 0): Fils {
  if (!s.debtTxnId || !s.debtAmount) return s.amount;
  const back = Math.min(s.debtAmount, Math.max(0, repaid(s.debtTxnId)));
  return s.amount - back;
}

/**
 * How much of each debt has been paid back, for `spendCost`. Takes the entries grouped by
 * friend, because "paid" is worked out between two people at a time.
 */
export function repaidLookup(txnsByFriend: Txn[][]): (txnId: string) => Fils {
  const out = new Map<string, Fils>();
  for (const list of txnsByFriend) {
    const amounts = new Map(list.map((t) => [t.id, t.amount]));
    for (const [id, st] of paidStates(list)) out.set(id, st.done ? amounts.get(id) ?? 0 : st.paid);
  }
  return (id) => out.get(id) ?? 0;
}

export type BarState = "ok" | "near" | "over";

export interface CategoryMonth {
  category: Category;
  /** The plan plus money moved in this month, less money moved out. */
  limit: Fils;
  spent: Fils;
  /** limit − spent. Negative = overspent by that much. */
  left: Fils;
  state: BarState;
  /** 0–1, for the bar. */
  share: number;
  spends: Spend[];
}

/** From this share of the limit the bar turns amber ("قريب من الحد"). */
export const NEAR_SHARE = 0.8;

export function barState(limit: Fils, spent: Fils): BarState {
  if (spent > limit) return "over";
  if (limit > 0 && spent >= limit * NEAR_SHARE) return "near";
  return "ok";
}

/**
 * One category's month: rule 1 of the SPEC (left = amount − this month's spends). A fixed
 * category is spent in full, so its left is 0.
 */
export function categoryMonth(
  c: Category, spends: Spend[], moves: Move[], month: MonthKey, repaid?: (txnId: string) => Fils,
): CategoryMonth {
  const mine = spends.filter((s) => s.categoryId === c.id && monthKey(s.at) === month).sort((a, b) => b.at - a.at);
  const recorded = mine.reduce((sum, s) => sum + spendCost(s, repaid), 0);
  let limit = c.amount;
  for (const m of moves) {
    if (m.month !== month) continue;
    if (m.to === c.id) limit += m.amount;
    if (m.from === c.id) limit -= m.amount;
  }
  // A fixed category counts as paid in full from the first of the month. Spends recorded on it
  // before it was made fixed only count if they come to more than its amount.
  const spent = isSpendable(c) ? recorded : Math.max(limit, recorded);
  const left = limit - spent;
  // A fixed bill paid in full is done, not "near the limit": only variable categories warn early
  const state = c.kind === "variable" ? barState(limit, spent) : spent > limit ? "over" : "ok";
  return { category: c, limit, spent, left, state, share: limit > 0 ? Math.min(1, spent / limit) : spent > 0 ? 1 : 0, spends: mine };
}

export interface SalaryMonth {
  salary: Salary;
  categories: CategoryMonth[];
  /** Sum of the categories' monthly plans. */
  allocated: Fils;
  /** salary − allocated − what was moved from it this month. Shown always; negative = over-planned. */
  unallocated: Fils;
  spent: Fils;
  left: Fils;
}

export function salaryMonth(
  s: Salary, categories: Category[], spends: Spend[], moves: Move[], month: MonthKey, repaid?: (txnId: string) => Fils,
): SalaryMonth {
  const cats = categories.filter((c) => c.salaryId === s.id).sort((a, b) => a.order - b.order);
  const ids = new Set(cats.map((c) => c.id));
  const rows = cats.map((c) => categoryMonth(c, spends, moves, month, repaid));
  const allocated = cats.reduce((sum, c) => sum + c.amount, 0);
  const fromFree = moves
    .filter((m) => m.month === month && m.from === null && ids.has(m.to))
    .reduce((sum, m) => sum + m.amount, 0);
  const spent = rows.reduce((sum, r) => sum + r.spent, 0);
  return { salary: s, categories: rows, allocated, unallocated: s.amount - allocated - fromFree, spent, left: s.amount - spent };
}

export interface BudgetMonth {
  salaries: SalaryMonth[];
  income: Fils;
  spent: Fils;
  /** income − spent: "باقي للشهر". Negative = the household spent more than it earns. */
  left: Fils;
  /** Unallocated money across all salaries. */
  unallocated: Fils;
}

export function budgetMonth(
  salaries: Salary[], categories: Category[], spends: Spend[], moves: Move[], month: MonthKey, repaid?: (txnId: string) => Fils,
): BudgetMonth {
  const rows = [...salaries].sort((a, b) => a.createdAt - b.createdAt)
    .map((s) => salaryMonth(s, categories, spends, moves, month, repaid));
  const income = rows.reduce((sum, r) => sum + r.salary.amount, 0);
  const spent = rows.reduce((sum, r) => sum + r.spent, 0);
  const unallocated = rows.reduce((sum, r) => sum + r.unallocated, 0);
  return { salaries: rows, income, spent, left: income - spent, unallocated };
}

/**
 * Rule 3: what a finished month sends to savings. The positive leftovers of the variable
 * categories, if the salary has "الباقي آخر الشهر يروح للتوفير" on and has a savings category.
 * Fixed categories keep their leftover (a bill may simply not have come yet).
 */
export function rolledToSavings(m: SalaryMonth): Fils {
  if (!m.salary.rollToSavings) return 0;
  if (!m.categories.some((c) => c.category.kind === "savings")) return 0;
  return m.categories
    .filter((c) => c.category.kind === "variable" && c.left > 0)
    .reduce((sum, c) => sum + c.left, 0);
}

export interface CoverOption {
  /** null = from the unallocated part. */
  from: string | null;
  /** How much it can give (all of it covers the overspend when ≥ need). */
  available: Fils;
}

/**
 * Rule 2: where an overspent category can take money from this month. The unallocated part
 * first, then the other categories of the same salary that still have money left (most first).
 * Savings and fixed categories aren't offered: rent shouldn't pay for a night out.
 */
export function coverOptions(m: SalaryMonth, categoryId: string): CoverOption[] {
  const out: CoverOption[] = [];
  if (m.unallocated > 0) out.push({ from: null, available: m.unallocated });
  const others = m.categories
    .filter((c) => c.category.id !== categoryId && c.category.kind === "variable" && c.left > 0)
    .sort((a, b) => b.left - a.left);
  for (const c of others) out.push({ from: c.category.id, available: c.left });
  return out;
}

/** The move that covers `need` from one option (never more than it has). */
export function coverMove(option: CoverOption, to: string, need: Fils, month: MonthKey): NewMove | null {
  const amount = Math.min(need, option.available);
  if (amount <= 0) return null;
  return { month, from: option.from, to, amount };
}

export interface QuickSpend {
  categoryId: string;
  amount: Fils;
  note: string;
}

/**
 * Rule 5: my last 3 different spends (same category and amount counted once), newest first,
 * as one-tap buttons. Only categories that still exist and can be spent from.
 */
export function quickSpends(spends: Spend[], me: Phone, categories: Category[], n = 3): QuickSpend[] {
  const live = new Set(categories.filter(isSpendable).map((c) => c.id));
  const seen = new Set<string>();
  const out: QuickSpend[] = [];
  for (const s of [...spends].sort((a, b) => b.at - a.at)) {
    if (s.by !== me || !live.has(s.categoryId)) continue;
    const key = `${s.categoryId}|${s.amount}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ categoryId: s.categoryId, amount: s.amount, note: s.note });
    if (out.length === n) break;
  }
  return out;
}

/** Next position at the end of a salary's list. */
export function nextOrder(categories: Category[], salaryId: string): number {
  return categories.filter((c) => c.salaryId === salaryId).reduce((m, c) => Math.max(m, c.order + 1), 0);
}

/**
 * New positions after moving one category up or down inside its salary.
 * Returns only the categories whose order changed.
 */
export function reorder(categories: Category[], id: string, dir: -1 | 1): { id: string; order: number }[] {
  const c = categories.find((x) => x.id === id);
  if (!c) return [];
  const list = categories.filter((x) => x.salaryId === c.salaryId).sort((a, b) => a.order - b.order);
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (j < 0 || j >= list.length) return [];
  [list[i], list[j]] = [list[j], list[i]];
  return list.map((x, k) => ({ id: x.id, order: k })).filter((x) => categories.find((y) => y.id === x.id)!.order !== x.order);
}

export interface Allocation {
  /** salary − categories: money not given to any category yet. Negative = over-planned. */
  free: Fils;
  /** 0–1, for the bar. */
  share: number;
  over: boolean;
}

/** How much of a salary its categories take (the salary screen's bar). */
export function allocation(salary: Fils, allocated: Fils): Allocation {
  return {
    free: salary - allocated,
    share: salary > 0 ? Math.min(1, allocated / salary) : allocated > 0 ? 1 : 0,
    over: allocated > salary,
  };
}

/** Sum of a salary's categories, leaving out one (the category being edited). */
export function allocatedTo(categories: Pick<Category, "id" | "salaryId" | "amount">[], salaryId: string, exceptId?: string): Fils {
  return categories.reduce((sum, c) => (c.salaryId === salaryId && c.id !== exceptId ? sum + c.amount : sum), 0);
}

/**
 * Most a category may take without the categories going over the salary (ESRAA: block it).
 * Never below zero.
 */
export function maxCategoryAmount(salary: Fils, categories: Pick<Category, "id" | "salaryId" | "amount">[], salaryId: string, exceptId?: string): Fils {
  return Math.max(0, salary - allocatedTo(categories, salaryId, exceptId));
}

/** Who may change a salary's amount and categories: its owner only (SPEC). */
export const canEditSalary = (s: Salary, me: Phone) => s.owner === me;

/** Clamps a typed pay day to 1–31. */
export function cleanPayDay(n: number): number {
  return Math.min(31, Math.max(1, Math.trunc(n) || 1));
}

export interface SetupRow {
  name: string;
  amount: Fils;
  kind: CategoryKind;
}

/**
 * The one-screen start: the categories picked, cleaned up and in order. Empty names and
 * repeated names are dropped; amounts below zero count as zero.
 */
export function setupCategories(salaryId: string, rows: SetupRow[], startOrder = 0): NewCategory[] {
  const seen = new Set<string>();
  const out: NewCategory[] = [];
  for (const r of rows) {
    const name = r.name.trim().slice(0, 40);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ salaryId, name, amount: Math.max(0, Math.trunc(r.amount)), kind: r.kind, order: startOrder + out.length });
  }
  return out;
}
