// Demo backend that runs entirely in the browser, with no server. Data is kept in
// localStorage, and each tab can sign in as a different user to see both sides.
import { makeTxn, type NewTxn, type Txn } from "@daftarna/core/ledger";
import { groupAdmin, joinRequestId } from "@daftarna/core/invite";
import type { Phone } from "@daftarna/core/phone";
import type { RawReceipt } from "@daftarna/core/receipt";
import type { Backend, Bill, Contact, Group, JoinRequest, NewBill, Order, PushState, TxnComment } from "./backend";

interface Store {
  users: Record<Phone, string>;
  cliq?: Record<Phone, string>;
  contacts: Record<Phone, Contact[]>;
  txns: Txn[];
  bills: Bill[];
  groups: Group[];
  comments: TxnComment[];
  orders: Order[];
  joinRequests: JoinRequest[];
}

const KEY = "daftarna-demo-v1";
const SESSION = "daftarna-demo-me";
export const DEMO_CODE = "123456";

const uid = () => (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

// In-memory copy, so the demo still works when browser storage is blocked
let memory: Store | null = null;

function load(): Store {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && s.users) return (memory = { groups: [], comments: [], orders: [], joinRequests: [], ...s });
  } catch { /* storage unavailable */ }
  return memory ?? (memory = { users: {}, contacts: {}, txns: [], bills: [], groups: [], comments: [], orders: [], joinRequests: [] });
}

function persist(s: Store) {
  memory = s;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* keep the in-memory copy */ }
}

export function createDemoBackend(): Backend {
  let store = load();
  let me: Phone | null = null;
  try { me = sessionStorage.getItem(SESSION) || localStorage.getItem(SESSION); } catch { /* */ }
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const save = () => { persist(store); emit(); };
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) { store = load(); emit(); }
  });
  const sub = (fn: () => void) => { listeners.add(fn); fn(); return () => { listeners.delete(fn); }; };
  const setMe = (p: Phone | null) => {
    me = p;
    try {
      if (p) { sessionStorage.setItem(SESSION, p); localStorage.setItem(SESSION, p); }
      else { sessionStorage.removeItem(SESSION); localStorage.removeItem(SESSION); }
    } catch { /* */ }
    emit();
  };

  return {
    mode: "demo",
    onAuth(cb) {
      return sub(() => cb(me ? { phone: me, name: store.users[me] ?? null, cliq: store.cliq?.[me] ?? "" } : null));
    },
    async startPhoneSignIn(phone) {
      await new Promise((r) => setTimeout(r, 300));
      return {
        async confirm(code) {
          if (code.trim() !== DEMO_CODE) throw new Error("bad-code");
          setMe(phone);
        },
      };
    },
    async saveName(name) {
      if (!me) throw new Error("not-signed-in");
      store.users[me] = name;
      save();
    },
    async saveMyCliq(alias) {
      if (!me) throw new Error("not-signed-in");
      (store.cliq ??= {})[me] = alias;
      save();
    },
    async signOut() { setMe(null); },

    watchContacts(cb) {
      return sub(() => cb(me ? [...(store.contacts[me] ?? [])] : []));
    },
    async saveContact(c) {
      if (!me) throw new Error("not-signed-in");
      const list = store.contacts[me] ?? (store.contacts[me] = []);
      const i = list.findIndex((x) => x.phone === c.phone);
      if (i >= 0) list[i] = { ...list[i], ...c }; else list.push(c);
      save();
    },
    async lookupUser(phone) {
      const n = store.users[phone];
      return n ? { name: n } : null;
    },

    watchGroups(cb) {
      return sub(() => cb(me ? store.groups.filter((g) => g.members.includes(me!)).map((g) => ({ ...g })) : []));
    },
    async createGroup(name, emoji) {
      if (!me) throw new Error("not-signed-in");
      const g: Group = { id: uid(), name, emoji, members: [me], names: { [me]: store.users[me] ?? "" }, createdBy: me, createdAt: Date.now() };
      store.groups.push(g);
      save();
      return { ...g };
    },
    async addGroupMember(groupId, c) {
      const g = store.groups.find((x) => x.id === groupId);
      if (!me || !g || !g.members.includes(me)) throw new Error("permission-denied");
      if (!g.members.includes(c.phone)) g.members = [...g.members, c.phone];
      g.names = { ...g.names, [c.phone]: g.names[c.phone] || c.name };
      save();
    },
    async leaveGroup(groupId) {
      const g = store.groups.find((x) => x.id === groupId);
      if (!me || !g || !g.members.includes(me)) throw new Error("permission-denied");
      g.members = g.members.filter((p) => p !== me);
      const names = { ...g.names }; delete names[me]; g.names = names;
      if (!g.members.length) store.groups = store.groups.filter((x) => x !== g);
      save();
    },
    async removeGroupMember(groupId, phone) {
      const g = store.groups.find((x) => x.id === groupId);
      if (!me || !g || g.createdBy !== me || phone === me) throw new Error("permission-denied");
      g.members = g.members.filter((p) => p !== phone);
      const names = { ...g.names }; delete names[phone]; g.names = names;
      save();
    },
    async deleteContact(phone) {
      if (!me) throw new Error("not-signed-in");
      store.contacts[me] = (store.contacts[me] ?? []).filter((c) => c.phone !== phone);
      save();
    },
    async deleteGroup(groupId) {
      const g = store.groups.find((x) => x.id === groupId);
      if (!me || !g || !(g.createdBy === me || (g.members.length === 1 && g.members[0] === me))) throw new Error("permission-denied");
      store.groups = store.groups.filter((x) => x !== g);
      save();
    },
    async getGroup(groupId) {
      const g = store.groups.find((x) => x.id === groupId);
      return g ? { ...g } : null;
    },
    async requestJoin(groupId) {
      const g = store.groups.find((x) => x.id === groupId);
      if (!me || !g) throw new Error("not-found");
      const id = joinRequestId(groupId, me);
      if (g.members.includes(me) || store.joinRequests.some((r) => r.id === id)) return;
      store.joinRequests.push({
        id, groupId, groupName: g.name, groupEmoji: g.emoji, phone: me, name: store.users[me] ?? "", admin: groupAdmin(g), createdAt: Date.now(),
      });
      save();
    },
    watchJoinRequests(cb) {
      return sub(() => cb(me ? store.joinRequests.filter((r) => r.admin === me || r.phone === me) : []));
    },
    async approveJoin(r) {
      const g = store.groups.find((x) => x.id === r.groupId);
      if (!store.joinRequests.some((x) => x.id === r.id)) throw new Error("request-gone");
      if (!me || !g || !g.members.includes(me) || r.admin !== me) throw new Error("permission-denied");
      if (!g.members.includes(r.phone)) g.members = [...g.members, r.phone];
      g.names = { ...g.names, [r.phone]: g.names[r.phone] || r.name };
      store.joinRequests = store.joinRequests.filter((x) => x.id !== r.id);
      save();
    },
    async removeJoinRequest(r) {
      if (!me || (r.admin !== me && r.phone !== me)) throw new Error("permission-denied");
      store.joinRequests = store.joinRequests.filter((x) => x.id !== r.id);
      save();
    },

    watchOrders(cb) {
      return sub(() => cb(me ? store.orders.filter((o) => o.parties.includes(me!)).map((o) => ({ ...o, lines: { ...o.lines } })) : []));
    },
    async createOrder(group, title, kind) {
      if (!me || !group.members.includes(me)) throw new Error("permission-denied");
      const o: Order = {
        id: uid(), groupId: group.id, title, lines: {}, parties: [...group.members], createdBy: me, createdAt: Date.now(), status: "open", ...(kind ? { kind } : {}),
      };
      store.orders.push(o);
      save();
      return { ...o };
    },
    async setOrderLine(orderId, phone, text) {
      const o = store.orders.find((x) => x.id === orderId);
      if (!me || !o || !o.parties.includes(me) || !o.parties.includes(phone)) throw new Error("permission-denied");
      o.lines = { ...o.lines, [phone]: text };
      save();
    },
    async closeOrder(orderId) {
      const o = store.orders.find((x) => x.id === orderId);
      if (!me || !o || !o.parties.includes(me)) throw new Error("permission-denied");
      o.status = "done";
      save();
    },
    async renameOrder(orderId, title) {
      const o = store.orders.find((x) => x.id === orderId);
      if (!me || !o || !o.parties.includes(me)) throw new Error("permission-denied");
      o.title = title.slice(0, 60);
      save();
    },

    watchComments(cb) {
      return sub(() => cb(me ? store.comments.filter((c) => c.parties.includes(me!)) : []));
    },
    async addComment(txn, text) {
      if (!me || !txn.parties.includes(me)) throw new Error("permission-denied");
      store.comments.push({
        id: uid(), txnId: txn.id, by: me, byName: store.users[me] ?? "", text, parties: [...txn.parties], createdAt: Date.now(),
      });
      save();
    },

    watchTxns(cb) {
      // Same privacy rule as the server: only entries I'm a party to
      return sub(() => cb(me ? store.txns.filter((t) => t.parties.includes(me!)) : []));
    },
    async addTxns(news: NewTxn[], bill?: NewBill, opId?: string) {
      if (!me) throw new Error("not-signed-in");
      // Same submission again: it's already recorded
      if (opId && store.bills.some((b) => b.id === opId)) return store.txns.filter((x) => x.billId === opId);
      if (opId && store.txns.some((x) => x.id.startsWith(`${opId}-`))) return store.txns.filter((x) => x.id.startsWith(`${opId}-`));
      const now = Date.now();
      let billId: string | undefined;
      if (bill) {
        billId = opId ?? uid();
        const parties = [...new Set([me, bill.payer, ...Object.keys(bill.shares)])];
        store.bills.push({ ...bill, id: billId, createdBy: me, parties, createdAt: now });
      }
      const made = news.map((t, i) => {
        if (t.createdBy !== me) throw new Error("permission-denied");
        const isParty = t.creditor === me || t.debtor === me;
        if (!isParty && !(bill && t.creditor === bill.payer)) throw new Error("permission-denied");
        if (t.kind === "reversal" && store.txns.some((x) => x.reverses === t.reverses)) throw new Error("already-reversed");
        // Same ids as Firebase: `${opId}-${i}` for a submission with an id
        return makeTxn({ ...t, billId: billId ?? t.billId }, opId ? `${opId}-${i}` : uid(), now);
      });
      store.txns.push(...made);
      save();
      return made;
    },

    async readReceipt() {
      await new Promise((r) => setTimeout(r, 1200));
      return SAMPLE_RECEIPT;
    },

    async pushState(): Promise<PushState> { return "unsupported"; },
    async enablePush(): Promise<PushState> { return "unsupported"; },
  };
}

/** Sample data: a few friends and entries created by both sides. */
export function seedDemo(backendMe: Phone, myName: string) {
  const store = load();
  const AHMAD = "+962782222222", LINA = "+962773333333", OMAR = "+962794444444";
  store.users[AHMAD] = "أحمد";
  store.users[LINA] = "لينا";
  store.users[backendMe] = myName;
  store.contacts[backendMe] = [
    { phone: AHMAD, name: "أحمد", cliq: "AHMAD22" },
    { phone: LINA, name: "لينا", cliq: "0773333333" },
    { phone: OMAR, name: "عمر" },
  ];
  store.contacts[AHMAD] = [{ phone: backendMe, name: myName }];
  store.contacts[LINA] = [{ phone: backendMe, name: myName }];
  const day = 86_400_000, now = Date.now();
  store.groups = store.groups.filter((g) => !g.members.includes(backendMe));
  store.groups.push(
    { id: uid(), name: "الأصدقاء", emoji: "🍕", members: [backendMe, AHMAD, LINA, OMAR],
      names: { [backendMe]: myName, [AHMAD]: "أحمد", [LINA]: "لينا", [OMAR]: "عمر" }, createdBy: backendMe, createdAt: now - 7 * day },
    { id: uid(), name: "العمل", emoji: "💼", members: [backendMe, AHMAD],
      names: { [backendMe]: myName, [AHMAD]: "أحمد" }, createdBy: backendMe, createdAt: now - 5 * day },
  );
  const mk = (t: NewTxn, ago: number) => makeTxn(t, uid(), now - ago * day);
  store.txns.push(
    mk({ creditor: backendMe, debtor: AHMAD, amount: 12000, kind: "lend", note: "تكسي المطار", createdBy: backendMe, createdByName: myName }, 6),
    mk({ creditor: LINA, debtor: backendMe, amount: 5500, kind: "split", note: "غدا من مطعم الريم", createdBy: LINA, createdByName: "لينا" }, 3),
    mk({ creditor: backendMe, debtor: LINA, amount: 2000, kind: "paidFor", note: "قهوة", createdBy: backendMe, createdByName: myName }, 2),
    mk({ creditor: backendMe, debtor: OMAR, amount: 3750, kind: "lend", note: "اشتراك نتفلكس", createdBy: backendMe, createdByName: myName }, 1),
  );
  persist(store);
  window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
}

const SAMPLE_RECEIPT: RawReceipt = {
  readable: true,
  restaurant: "مطعم الريم",
  currency: "JOD",
  items: [
    { name: "شاورما عربي دبل", qty: 2, unit_price: 3.75, line_total: 7.5 },
    { name: "Fattoush سلطة فتوش", qty: 1, unit_price: 2.5, line_total: 2.5 },
    { name: "حمص بيروتي", qty: 1, unit_price: 1.75, line_total: 1.75 },
    { name: "Mixed Grill مشاوي مشكلة", qty: 1, unit_price: 9.5, line_total: 9.5 },
    { name: "ليمون ونعنع", qty: 3, unit_price: 1.5, line_total: 4.5 },
  ],
  subtotal: 25.75,
  tax: 4.532,
  service: 2.575,
  delivery: 0,
  discount: 0,
  total: 32.857,
};
