// Demo backend for the browser preview (`npx expo start --web`): no Firebase, sample data,
// kept in the browser's localStorage. Sign in with any Jordanian number and the code 123456.
// The phone app never loads this file (see nativeBackend.web.ts).
import type { BudgetData, Contact, Group, JoinRequest, Order, PushState, TxnComment } from "@daftarna/core/backend";
import type { Budget, Category, Salary, Spend } from "@daftarna/core/budget";
import { makeTxn, type NewTxn, type Txn } from "@daftarna/core/ledger";
import { groupAdmin, joinRequestId } from "@daftarna/core/invite";
import type { Phone } from "@daftarna/core/phone";
import { SAMPLE_RECEIPT } from "@daftarna/core/sampleReceipt";

import type { NativeBackend } from "./nativeBackend";

interface Store {
  me: Phone | null;
  users: Record<Phone, string>;
  contacts: Record<Phone, Contact[]>;
  txns: Txn[];
  groups: Group[];
  orders?: Order[];
  joinRequests?: JoinRequest[];
  budgets?: Budget[];
  budgetData?: Record<string, BudgetData>;
}

// v3: adds the sample budget. v2: the demo gift is no longer inside the group, so older saved demos start over
const KEY = "daftarna-mobile-demo-v3";
export const DEMO_CODE = "123456";
const DAY = 86_400_000;

let n = 0;
const uid = () => `${Date.now().toString(36)}-${(n++).toString(36)}`;

// The browser preview has localStorage; anywhere else the demo lives in memory only
const storage = (globalThis as { localStorage?: { getItem(k: string): string | null; setItem(k: string, v: string): void } }).localStorage;

function load(): Store {
  try {
    const s = JSON.parse(storage?.getItem(KEY) ?? "null");
    if (s?.users) return s;
  } catch { /* start fresh */ }
  return { me: null, users: {}, contacts: {}, txns: [], groups: [], orders: [] };
}

/** A few friends, debts both ways (one recorded by the friend, one old enough for a reminder), and a group. */
export function seed(store: Store, me: Phone, myName: string) {
  const AHMAD = "+962782222222", LINA = "+962773333333", OMAR = "+962794444444", LOCAL = "~demo-sami";
  store.users[AHMAD] = "أحمد";
  store.users[LINA] = "لينا";
  store.contacts[me] = [
    { phone: AHMAD, name: "أحمد", cliq: "AHMAD22" },
    { phone: LINA, name: "لينا" },
    { phone: OMAR, name: "عمر" },
    { phone: LOCAL, name: "سامي" },
  ];
  const now = Date.now();
  store.groups = [{
    id: uid(), name: "شلة الجامعة", emoji: "🍕", members: [me, AHMAD, LINA, OMAR],
    names: { [me]: myName, [AHMAD]: "أحمد", [LINA]: "لينا", [OMAR]: "عمر" }, createdBy: me, createdAt: now - 20 * DAY,
  }];
  const mk = (t: NewTxn, daysAgo: number) => makeTxn(t, uid(), now - daysAgo * DAY);
  store.txns = [
    mk({ creditor: me, debtor: AHMAD, amount: 12500, kind: "lend", note: "عشاء الخميس", createdBy: me, createdByName: myName }, 30),
    mk({ creditor: AHMAD, debtor: me, amount: 4500, kind: "lend", note: "تكسي المطار", createdBy: AHMAD, createdByName: "أحمد" }, 5),
    mk({ creditor: LINA, debtor: me, amount: 15000, kind: "split", note: "هدية عيد ميلاد ريم", createdBy: LINA, createdByName: "لينا" }, 7),
    mk({ creditor: me, debtor: OMAR, amount: 20000, kind: "paidFor", note: "تذاكر الحفلة", createdBy: me, createdByName: myName }, 45),
    mk({ creditor: me, debtor: LOCAL, amount: 2500, kind: "lend", note: "قهوة", createdBy: me, createdByName: myName }, 1),
  ];
  // A shared household budget with two salaries, as in docs/screens/BudgetHome.png
  const b: Budget = { id: uid(), name: "ميزانية البيت", members: [me, AHMAD], names: { [me]: myName, [AHMAD]: "أحمد" }, owner: me, createdAt: now - 40 * DAY };
  const mine: Salary = { id: uid(), name: `راتب ${myName}`, owner: me, amount: 650_000, payDay: 1, rollToSavings: true, createdAt: now - 40 * DAY };
  const his: Salary = { id: uid(), name: "راتب أحمد", owner: AHMAD, amount: 500_000, payDay: 25, rollToSavings: false, createdAt: now - 39 * DAY };
  const c = (salaryId: string, name: string, amount: number, kind: Category["kind"], order: number): Category => ({ id: uid(), salaryId, name, amount, kind, order });
  const cats = [
    c(mine.id, "إيجار", 250_000, "fixed", 0), c(mine.id, "بقالة", 120_000, "variable", 1),
    c(mine.id, "كهرباء وماء", 50_000, "fixed", 2), c(mine.id, "توفير", 0, "savings", 3),
    c(his.id, "أقساط", 200_000, "fixed", 0), c(his.id, "مشاوير", 80_000, "variable", 1),
    c(his.id, "مواصلات", 60_000, "variable", 2), c(his.id, "قهوة", 30_000, "variable", 3),
  ];
  const [rent, grocery, power, , loan, outings, transport, coffee] = cats;
  const sp = (cat: Category, amount: number, note: string, daysAgo: number, by: Phone = me): Spend =>
    ({ id: uid(), categoryId: cat.id, amount, note, by, byName: by === me ? myName : "أحمد", at: now - daysAgo * DAY });
  const today = new Date(now).getDate() - 1; // never before the 1st of this month
  const d = (n: number) => Math.min(n, today);
  store.budgets = [b];
  store.budgetData = {
    [b.id]: {
      salaries: [mine, his],
      categories: cats,
      spends: [
        sp(rent, 250_000, "", d(14)), sp(power, 10_000, "", d(9)), sp(grocery, 52_500, "كارفور", d(6)),
        sp(loan, 200_000, "", d(12), AHMAD), sp(outings, 30_000, "سينما", d(1)), sp(outings, 25_000, "مطعم الجمعة", d(5), AHMAD),
        sp(outings, 18_000, "بنزين مشوار البحر", d(7), AHMAD), sp(outings, 12_000, "كنافة", d(9)),
        sp(transport, 38_000, "", d(3), AHMAD), sp(coffee, 2_500, "", d(0)), sp(coffee, 15_000, "", d(4), AHMAD),
      ],
      moves: [],
    },
  };
  // Someone who opened the invite link and waits for my approval
  const RANA = "+962795555555";
  const g0 = store.groups[0];
  store.joinRequests = [{
    id: joinRequestId(g0.id, RANA), groupId: g0.id, groupName: g0.name, groupEmoji: g0.emoji, phone: RANA, name: "رنا", admin: groupAdmin(g0), createdAt: now - 3_600_000,
  }];
  // An open order in the group, half filled in
  store.orders = [{
    id: uid(), groupId: store.groups[0].id, title: "طلب الخميس", lines: { [AHMAD]: "شاورما وبيبسي", [LINA]: "فتوش" },
    parties: [...store.groups[0].members], createdBy: AHMAD, createdAt: now - DAY, status: "open",
  }];
}

export function createDemoBackend(): NativeBackend {
  let store = load();
  const listeners = new Set<() => void>();
  const save = () => {
    try { storage?.setItem(KEY, JSON.stringify(store)); } catch { /* memory only */ }
    listeners.forEach((l) => l());
  };
  const sub = (fn: () => void) => { listeners.add(fn); fn(); return () => { listeners.delete(fn); }; };
  const me = () => { if (!store.me) throw new Error("not-signed-in"); return store.me; };
  const unsupported = async (): Promise<never> => { throw new Error("demo-unsupported"); };
  const group = (id: string) => { const g = store.groups.find((x) => x.id === id); if (!g) throw new Error("not-found"); return g; };
  const order = (id: string) => { const o = store.orders?.find((x) => x.id === id); if (!o) throw new Error("not-found"); return o; };
  const budget = (id: string) => { const b = store.budgets?.find((x) => x.id === id); if (!b) throw new Error("not-found"); return b; };
  const bdata = (id: string) => { budget(id); return ((store.budgetData ??= {})[id] ??= { salaries: [], categories: [], spends: [], moves: [] }); };
  const category = (id: string, cid: string) => { const c = bdata(id).categories.find((x) => x.id === cid); if (!c) throw new Error("not-found"); return c; };
  /** As the security rules say: only the salary's owner changes it and its categories. */
  const ownSalary = (id: string, sid: string) => {
    const s = bdata(id).salaries.find((x) => x.id === sid);
    if (!s) throw new Error("not-found");
    if (s.owner !== me()) throw new Error("permission-denied");
    return s;
  };
  const addMember = (id: string, phone: Phone, name: string) => {
    const g = group(id);
    if (!g.members.includes(phone)) g.members = [...g.members, phone];
    g.names = { ...g.names, [phone]: name };
    save();
  };

  return {
    mode: "demo",
    onAuth: (cb) => sub(() => cb(store.me ? { phone: store.me, name: store.users[store.me] ?? null, cliq: "" } : null)),
    async startPhoneSignIn(phone) {
      return {
        async confirm(code) {
          if (code.trim() !== DEMO_CODE) throw new Error("auth/invalid-verification-code");
          store.me = phone;
          save();
        },
      };
    },
    async saveName(name) {
      const p = me();
      const fresh = !store.users[p];
      store.users[p] = name;
      if (fresh) seed(store, p, name); // first sign-in: fill the screens with sample data
      save();
    },
    async saveMyCliq() { /* not in the demo */ },
    async signOut() { store = { ...store, me: null }; save(); },

    watchContacts: (cb) => sub(() => cb(store.me ? [...(store.contacts[store.me] ?? [])] : [])),
    async saveContact(c) {
      const list = store.contacts[me()] ??= [];
      const i = list.findIndex((x) => x.phone === c.phone);
      if (i >= 0) list[i] = { ...list[i], ...c }; else list.push(c);
      save();
    },
    async lookupUser(phone) { const nm = store.users[phone]; return nm ? { name: nm } : null; },
    async deleteContact(phone) {
      store.contacts[me()] = (store.contacts[me()] ?? []).filter((c) => c.phone !== phone);
      save();
    },

    watchGroups: (cb) => sub(() => cb(store.me ? store.groups.filter((g) => g.members.includes(store.me!)).map((g) => ({ ...g })) : [])),
    async createGroup(name, emoji) {
      const p = me();
      const g: Group = { id: uid(), name, emoji, members: [p], names: { [p]: store.users[p] ?? "" }, createdBy: p, createdAt: Date.now() };
      store.groups.push(g);
      save();
      return g;
    },
    async addGroupMember(id, c) { addMember(id, c.phone, c.name); },
    async removeGroupMember(id, phone) {
      const g = group(id);
      g.members = g.members.filter((x) => x !== phone);
      save();
    },
    async leaveGroup(id) {
      const g = group(id);
      g.members = g.members.filter((x) => x !== me());
      if (!g.members.length) store.groups = store.groups.filter((x) => x.id !== id);
      save();
    },
    async deleteGroup(id) { store.groups = store.groups.filter((x) => x.id !== id); save(); },
    async requestJoin(id) {
      const g = group(id), p = me(), rid = joinRequestId(id, p);
      const all = store.joinRequests ??= [];
      if (g.members.includes(p) || all.some((r) => r.id === rid)) return;
      all.push({ id: rid, groupId: id, groupName: g.name, groupEmoji: g.emoji, phone: p, name: store.users[p] ?? "", admin: groupAdmin(g), createdAt: Date.now() });
      save();
    },
    watchJoinRequests: (cb) => sub(() => cb((store.joinRequests ?? []).filter((r) => r.admin === store.me || r.phone === store.me))),
    async approveJoin(r) {
      if (r.admin !== me()) throw new Error("permission-denied");
      if (!store.joinRequests?.some((x) => x.id === r.id)) throw new Error("request-gone");
      store.joinRequests = store.joinRequests.filter((x) => x.id !== r.id);
      addMember(r.groupId, r.phone, r.name);
    },
    async removeJoinRequest(r) {
      store.joinRequests = (store.joinRequests ?? []).filter((x) => x.id !== r.id);
      save();
    },
    async getGroup(id) { return store.groups.find((g) => g.id === id) ?? null; },

    watchComments(cb: (c: TxnComment[]) => void) { cb([]); return () => {}; },
    addComment: unsupported,
    watchOrders: (cb) => sub(() => cb(store.me ? (store.orders ?? []).filter((o) => o.parties.includes(store.me!)).map((o) => ({ ...o })) : [])),
    async createOrder(g, title, kind) {
      const o: Order = { id: uid(), groupId: g.id, title, lines: {}, parties: [...g.members], createdBy: me(), createdAt: Date.now(), status: "open", ...(kind ? { kind } : {}) };
      (store.orders ??= []).push(o);
      save();
      return o;
    },
    async setOrderLine(id, phone, text) { const o = order(id); o.lines = { ...o.lines, [phone]: text }; save(); },
    async closeOrder(id) { order(id).status = "done"; save(); },
    async renameOrder(id, title) { order(id).title = title.slice(0, 60); save(); },

    watchTxns: (cb) => sub(() => cb(store.me ? store.txns.filter((t) => t.parties.includes(store.me!)) : [])),
    async addTxns(news: NewTxn[], bill?: { payer: Phone; shares: Record<Phone, number> }, opId?: string) {
      const p = me();
      const made = news.map((t, i) => {
        // As the security rules say: a debt I'm part of, or a share of a bill saved with it
        // (someone else paid a gift: their entries with the others are written by me, from the bill)
        const billShare = t.kind === "split" && !!bill && t.creditor === bill.payer && bill.shares[t.debtor] === t.amount;
        if (t.createdBy !== p || (!t.groupId && t.creditor !== p && t.debtor !== p && !billShare)) throw new Error("permission-denied");
        // Same ids as the real backend, so the group page can tell which order a debt came from
        const id = opId ? `${opId}-${i}` : uid();
        if (store.txns.some((x) => x.id === id)) throw new Error("already-exists");
        return makeTxn(t, id);
      });
      store.txns.push(...made);
      save();
      return made;
    },

    watchBudgets: (cb) => sub(() => cb(store.me ? (store.budgets ?? []).filter((x) => x.members.includes(store.me!)).map((x) => ({ ...x })) : [])),
    watchBudget: (id, cb) => sub(() => {
      const d = store.budgetData?.[id];
      cb(d ? { salaries: [...d.salaries], categories: [...d.categories], spends: [...d.spends], moves: [...d.moves] } : { salaries: [], categories: [], spends: [], moves: [] });
    }),
    async createBudget(name) {
      const p = me();
      const b: Budget = { id: uid(), name, members: [p], names: { [p]: store.users[p] ?? "" }, owner: p, createdAt: Date.now() };
      (store.budgets ??= []).push(b);
      (store.budgetData ??= {})[b.id] = { salaries: [], categories: [], spends: [], moves: [] };
      save();
      return b;
    },
    async addBudgetMember(id, c) {
      const b = budget(id);
      if (b.owner !== me()) throw new Error("permission-denied");
      if (!b.members.includes(c.phone)) b.members = [...b.members, c.phone];
      b.names = { ...b.names, [c.phone]: c.name };
      save();
    },
    async removeBudgetMember(id, phone) {
      const b = budget(id);
      if (b.owner !== me()) throw new Error("permission-denied");
      b.members = b.members.filter((x) => x !== phone);
      save();
    },
    async leaveBudget(id) {
      const b = budget(id);
      b.members = b.members.filter((x) => x !== me());
      save();
    },
    async addSalary(id, x) {
      const s: Salary = { ...x, id: uid(), owner: me(), createdAt: Date.now() };
      bdata(id).salaries.push(s);
      save();
      return s;
    },
    async updateSalary(id, sid, patch) {
      const s = ownSalary(id, sid);
      Object.assign(s, patch);
      save();
    },
    async deleteSalary(id, sid) {
      ownSalary(id, sid);
      const d = bdata(id);
      d.salaries = d.salaries.filter((x) => x.id !== sid);
      d.categories = d.categories.filter((x) => x.salaryId !== sid);
      save();
    },
    async addCategory(id, c) {
      ownSalary(id, c.salaryId);
      const x: Category = { ...c, id: uid() };
      bdata(id).categories.push(x);
      save();
      return x;
    },
    async updateCategory(id, cid, patch) {
      const c = category(id, cid);
      ownSalary(id, c.salaryId);
      Object.assign(c, patch);
      save();
    },
    async deleteCategory(id, cid) {
      ownSalary(id, category(id, cid).salaryId);
      const d = bdata(id);
      d.categories = d.categories.filter((x) => x.id !== cid);
      save();
    },
    async addSpend(id, x, debt) {
      const p = me();
      let link = {};
      if (debt) {
        const t = makeTxn(debt, uid());
        store.txns.push(t);
        link = { debtTxnId: t.id, debtAmount: t.amount };
      }
      const s: Spend = { ...x, ...link, id: uid(), by: p, byName: store.users[p] ?? "" };
      bdata(id).spends.push(s);
      save();
      return s;
    },
    async deleteSpend(id, sid) {
      const d = bdata(id);
      if (d.spends.find((x) => x.id === sid)?.by !== me()) throw new Error("permission-denied");
      d.spends = d.spends.filter((x) => x.id !== sid);
      save();
    },
    async addMove(id, mv) {
      ownSalary(id, category(id, mv.to).salaryId);
      bdata(id).moves.push({ ...mv, id: uid(), by: me() });
      save();
    },

    async readReceipt() {
      await new Promise((r) => setTimeout(r, 1200));
      return SAMPLE_RECEIPT;
    },
    async pushState(): Promise<PushState> { return "unsupported"; },
    async enablePush(): Promise<PushState> { return "unsupported"; },
  };
}
