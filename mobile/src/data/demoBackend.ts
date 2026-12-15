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
}

const KEY = "daftarna-mobile-demo-v1";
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
  return { me: null, users: {}, contacts: {}, txns: [], groups: [] };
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
    mk({ creditor: LINA, debtor: me, amount: 15000, kind: "split", note: "هدية عيد ميلاد ريم", createdBy: LINA, createdByName: "لينا", groupId: store.groups[0].id }, 7),
    mk({ creditor: me, debtor: OMAR, amount: 20000, kind: "paidFor", note: "تذاكر الحفلة", createdBy: me, createdByName: myName }, 45),
    mk({ creditor: me, debtor: LOCAL, amount: 2500, kind: "lend", note: "قهوة", createdBy: me, createdByName: myName }, 1),
  ];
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

    watchGroups: (cb) => sub(() => cb(store.me ? store.groups.filter((g) => g.members.includes(store.me!)) : [])),
    createGroup: unsupported, addGroupMember: unsupported, leaveGroup: unsupported, removeGroupMember: unsupported,
    deleteGroup: unsupported, joinGroup: unsupported,
    async getGroup(id) { return store.groups.find((g) => g.id === id) ?? null; },

    watchComments(cb: (c: TxnComment[]) => void) { cb([]); return () => {}; },
    addComment: unsupported,
    watchOrders(cb: (o: Order[]) => void) { cb([]); return () => {}; },
    createOrder: unsupported, setOrderLine: unsupported, closeOrder: unsupported, renameOrder: unsupported,

    watchTxns: (cb) => sub(() => cb(store.me ? store.txns.filter((t) => t.parties.includes(store.me!)) : [])),
    async addTxns(news: NewTxn[]) {
      const p = me();
      const made = news.map((t) => {
        if (t.createdBy !== p || (t.creditor !== p && t.debtor !== p)) throw new Error("permission-denied");
        return makeTxn(t, uid());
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
