// Demo backend for the browser preview (`npx expo start --web`): no Firebase, sample data,
// kept in the browser's localStorage. Sign in with any Jordanian number and the code 123456.
// The phone app never loads this file (see nativeBackend.web.ts).
import type { Contact, Group, Order, PushState, TxnComment } from "@daftarna/core/backend";
import { makeTxn, type NewTxn, type Txn } from "@daftarna/core/ledger";
import type { Phone } from "@daftarna/core/phone";
import type { RawReceipt } from "@daftarna/core/receipt";

import type { NativeBackend } from "./nativeBackend";

interface Store {
  me: Phone | null;
  users: Record<Phone, string>;
  contacts: Record<Phone, Contact[]>;
  txns: Txn[];
  groups: Group[];
  orders?: Order[];
}

// v2: the demo gift is no longer inside the group, so older saved demos start over
const KEY = "daftarna-mobile-demo-v2";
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
    async joinGroup(id) { addMember(id, me(), store.users[me()] ?? ""); },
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

    readReceipt: (): Promise<RawReceipt> => unsupported(),
    async pushState(): Promise<PushState> { return "unsupported"; },
    async enablePush(): Promise<PushState> { return "unsupported"; },
  };
}
