// Mobile backend: the same Backend contract and Firestore layout as the web's firebaseBackend.ts,
// on @react-native-firebase (native Firebase SDKs). Keep the two in step: both apps write the same
// documents, and firestore.rules checks them the same way.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApp } from "@react-native-firebase/app";
import { getAuth, onAuthStateChanged, signInWithPhoneNumber, signOut as fbSignOut } from "@react-native-firebase/auth";
import {
  collection, deleteDoc, doc, FieldPath, getDoc, getDocs, getFirestore, onSnapshot, query, runTransaction, serverTimestamp,
  setDoc, Timestamp, updateDoc, where, writeBatch,
} from "@react-native-firebase/firestore";
import { getFunctions, httpsCallable } from "@react-native-firebase/functions";
import type { Backend, BudgetBackend, BudgetData, Contact, Group, JoinRequest, NewBill, Order, PushState, TxnComment } from "@daftarna/core/backend";
import { prevMonthStart, type Budget, type Category, type Move, type Salary, type Spend } from "@daftarna/core/budget";
import { makeTxn, type NewTxn, type Txn } from "@daftarna/core/ledger";
import { groupAdmin, joinRequestId } from "@daftarna/core/invite";
import type { Phone } from "@daftarna/core/phone";
import type { RawReceipt } from "@daftarna/core/receipt";

/** A bill photo as the mobile app has it (expo-image-picker can return base64 directly). */
export interface ReceiptPhoto {
  base64: string;
  mediaType: string;
}

/** Native phone sign-in needs nothing from the screen: no reCAPTCHA holder. */
export type NativeBackend = Backend<void, ReceiptPhoto> & BudgetBackend;

type Data = Record<string, unknown>;
const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : Date.now());
/** Firestore rejects undefined fields. */
const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export function createNativeBackend(): NativeBackend {
  const app = getApp();
  const auth = getAuth(app);
  auth.languageCode = "ar";
  const db = getFirestore(app);
  const fns = getFunctions(app, "europe-west1");

  let me: { uid: string; phone: Phone } | null = null;
  const need = () => { if (!me) throw new Error("not-signed-in"); return me; };
  let myName = "";

  const toTxn = (id: string, d: Data): Txn => ({ ...(d as unknown as Txn), id, createdAt: millis(d.createdAt) });
  const toGroup = (id: string, d: Data): Group => ({
    id, name: d.name as string, emoji: d.emoji as string, members: (d.members as Phone[]) ?? [],
    names: (d.names as Record<Phone, string>) ?? {}, createdBy: d.createdBy as Phone, createdAt: millis(d.createdAt),
  });

  const toJoinRequest = (id: string, d: Data): JoinRequest => ({
    ...(d as unknown as JoinRequest), id, createdAt: millis(d.createdAt),
  });

  /**
   * Adds one person to a group (read, merge, write in a transaction so concurrent joins don't clash).
   * `request`: the join request being approved; cleared together with the add, and nothing happens if it was taken back.
   */
  async function addToGroup(groupId: string, phone: Phone, name: string, request?: ReturnType<typeof doc>) {
    const ref = doc(db, "groups", groupId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (request && !(await tx.get(request)).exists()) throw new Error("request-gone");
      if (!snap.exists()) throw new Error("not-found");
      if (request) tx.delete(request);
      const g = snap.data() as Data;
      const members = (g.members as Phone[]) ?? [];
      const names = (g.names as Record<Phone, string>) ?? {};
      if (members.includes(phone) && names[phone]) return;
      tx.update(ref, {
        members: members.includes(phone) ? members : [...members, phone],
        names: { ...names, [phone]: names[phone] || name },
      });
    });
  }

  return {
    mode: "native",
    onAuth(cb) {
      let unsubProfile: (() => void) | null = null;
      let current = 0;
      const un = onAuthStateChanged(auth, (u) => {
        unsubProfile?.(); unsubProfile = null;
        const run = ++current;
        if (!u || !u.phoneNumber) { me = null; cb(null); return; }
        const phone = u.phoneNumber;
        me = { uid: u.uid, phone };
        // Open straight away with the name remembered on this phone; the profile read can be slow
        const nameKey = `daftarna-name-${u.uid}`;
        let cached = "";
        let cliq = "";
        void AsyncStorage.getItem(nameKey).catch(() => null).then((v) => {
          if (run !== current || !v || cached) return;
          cached = v; myName = v; cb({ phone, name: v });
        });
        unsubProfile = onSnapshot(doc(db, "users", u.uid), (s) => {
          const d = (s.data() ?? {}) as Data;
          myName = (d.name as string) || "";
          const c = (d.cliq as string) || "";
          if (myName) void AsyncStorage.setItem(nameKey, myName).catch(() => {});
          if (myName !== cached || !cached || c !== cliq) cb({ phone, name: myName || null, cliq: c });
          cached = myName; cliq = c;
        }, () => { if (!cached) cb({ phone, name: null }); });
      });
      return () => { current++; un(); unsubProfile?.(); };
    },
    async startPhoneSignIn(phone) {
      const res = await signInWithPhoneNumber(auth, phone);
      return { async confirm(code) { await res.confirm(code.trim()); } };
    },
    async saveName(name) {
      const m = need();
      const batch = writeBatch(db);
      batch.set(doc(db, "users", m.uid), { phone: m.phone, name }, { merge: true });
      batch.set(doc(db, "phones", m.phone), { uid: m.uid, name });
      await batch.commit();
    },
    async saveMyCliq(alias) {
      const m = need();
      await setDoc(doc(db, "users", m.uid), { cliq: alias }, { merge: true });
    },
    async signOut() { await fbSignOut(auth); },

    watchContacts(cb) {
      const m = need();
      return onSnapshot(collection(db, "users", m.uid, "contacts"), (s) => {
        cb(s.docs.map((d) => d.data() as Contact));
      });
    },
    async saveContact(c) {
      const m = need();
      // Merge, so renaming someone keeps their CliQ
      await setDoc(doc(db, "users", m.uid, "contacts", c.phone),
        { phone: c.phone, name: c.name, ...(c.cliq !== undefined ? { cliq: c.cliq } : {}), ...(c.movedTo ? { movedTo: c.movedTo } : {}) }, { merge: true });
    },
    async lookupUser(phone) {
      const s = await getDoc(doc(db, "phones", phone));
      return s.exists() ? { name: String((s.data() as Data).name ?? "") } : null;
    },

    watchGroups(cb) {
      const m = need();
      const q = query(collection(db, "groups"), where("members", "array-contains", m.phone));
      return onSnapshot(q, (s) => cb(s.docs.map((d) => toGroup(d.id, d.data({ serverTimestamps: "estimate" }) as Data))));
    },
    async createGroup(name, emoji) {
      const m = need();
      const ref = doc(collection(db, "groups"));
      const data = { name, emoji, members: [m.phone], names: { [m.phone]: myName }, createdBy: m.phone };
      await setDoc(ref, { ...data, createdAt: serverTimestamp() });
      return { ...data, id: ref.id, createdAt: Date.now() };
    },
    async addGroupMember(groupId, c) { need(); await addToGroup(groupId, c.phone, c.name); },
    async getGroup(groupId) {
      need();
      try {
        const s = await getDoc(doc(db, "groups", groupId));
        return s.exists() ? toGroup(s.id, s.data() as Data) : null;
      } catch { return null; }
    },
    async requestJoin(groupId) {
      const m = need();
      const ref = doc(db, "joinRequests", joinRequestId(groupId, m.phone));
      await runTransaction(db, async (tx) => {
        const [group, sent] = [await tx.get(doc(db, "groups", groupId)), await tx.get(ref)];
        if (!group.exists()) throw new Error("not-found");
        const g = toGroup(groupId, group.data() as Data);
        if (sent.exists() || g.members.includes(m.phone)) return;
        tx.set(ref, {
          groupId, groupName: g.name, groupEmoji: g.emoji, phone: m.phone, name: myName, admin: groupAdmin(g), createdAt: serverTimestamp(),
        });
      });
    },
    watchJoinRequests(cb) {
      const m = need();
      // Two queries: the ones I decide on, and the ones I sent
      const parts: Record<"admin" | "phone", JoinRequest[]> = { admin: [], phone: [] };
      const watch = (field: "admin" | "phone") =>
        onSnapshot(query(collection(db, "joinRequests"), where(field, "==", m.phone)), (s) => {
          parts[field] = s.docs.map((d) => toJoinRequest(d.id, d.data({ serverTimestamps: "estimate" }) as Data));
          cb([...parts.admin, ...parts.phone]);
        });
      const a = watch("admin"), b = watch("phone");
      return () => { a(); b(); };
    },
    async approveJoin(r) {
      need();
      await addToGroup(r.groupId, r.phone, r.name, doc(db, "joinRequests", r.id));
    },
    async removeJoinRequest(r) { need(); await deleteDoc(doc(db, "joinRequests", r.id)); },
    async leaveGroup(groupId) {
      const m = need();
      const ref = doc(db, "groups", groupId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const g = snap.data() as Data;
        const members = ((g.members as Phone[]) ?? []).filter((p) => p !== m.phone);
        if (!members.length) { tx.delete(ref); return; } // the last one out takes it down
        const names = { ...((g.names as Record<Phone, string>) ?? {}) };
        delete names[m.phone];
        tx.update(ref, { members, names });
      });
    },
    async removeGroupMember(groupId, phone) {
      need();
      const ref = doc(db, "groups", groupId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const g = snap.data() as Data;
        const names = { ...((g.names as Record<Phone, string>) ?? {}) };
        delete names[phone];
        tx.update(ref, { members: ((g.members as Phone[]) ?? []).filter((p) => p !== phone), names });
      });
    },
    async deleteContact(phone) { const m = need(); await deleteDoc(doc(db, "users", m.uid, "contacts", phone)); },
    async deleteGroup(groupId) { need(); await deleteDoc(doc(db, "groups", groupId)); },

    watchOrders(cb) {
      const m = need();
      const q = query(collection(db, "orders"), where("parties", "array-contains", m.phone));
      return onSnapshot(q, (s) => cb(s.docs.map((d) => {
        const x = d.data({ serverTimestamps: "estimate" }) as Data;
        return { ...(x as unknown as Order), id: d.id, lines: (x.lines as Order["lines"]) ?? {}, createdAt: millis(x.createdAt) };
      })));
    },
    async createOrder(group, title, kind) {
      const m = need();
      const ref = doc(collection(db, "orders"));
      const data = { groupId: group.id, title, lines: {}, parties: group.members, createdBy: m.phone, status: "open" as const, ...(kind ? { kind } : {}) };
      await setDoc(ref, { ...data, createdAt: serverTimestamp() });
      return { ...data, id: ref.id, createdAt: Date.now() };
    },
    async setOrderLine(orderId, phone, text) {
      need();
      // FieldPath, because phone numbers start with "+"
      await updateDoc(doc(db, "orders", orderId), new FieldPath("lines", phone), text);
    },
    async closeOrder(orderId) {
      need();
      await updateDoc(doc(db, "orders", orderId), { status: "done" });
    },
    async renameOrder(orderId, title) {
      need();
      await updateDoc(doc(db, "orders", orderId), { title: title.slice(0, 60) });
    },

    watchComments(cb) {
      const m = need();
      const q = query(collection(db, "comments"), where("parties", "array-contains", m.phone));
      return onSnapshot(q, (s) => cb(s.docs.map((d) => {
        const x = d.data({ serverTimestamps: "estimate" }) as Data;
        return { ...(x as unknown as TxnComment), id: d.id, createdAt: millis(x.createdAt) };
      })));
    },
    async addComment(txn, text) {
      const m = need();
      await setDoc(doc(collection(db, "comments")), {
        txnId: txn.id, by: m.phone, byName: myName, text, parties: txn.parties, createdAt: serverTimestamp(),
      });
    },

    watchTxns(cb) {
      const m = need();
      const q = query(collection(db, "txns"), where("parties", "array-contains", m.phone));
      return onSnapshot(q, (s) => cb(s.docs.map((d) => toTxn(d.id, d.data({ serverTimestamps: "estimate" }) as Data))));
    },
    async addTxns(news: NewTxn[], bill?: NewBill, opId?: string) {
      const m = need();
      const batch = writeBatch(db);
      let billId: string | undefined;
      if (bill) {
        const ref = opId ? doc(db, "bills", opId) : doc(collection(db, "bills"));
        billId = ref.id;
        const parties = [...new Set([m.phone, bill.payer, ...Object.keys(bill.shares)])];
        batch.set(ref, { ...bill, createdBy: m.phone, parties, createdAt: serverTimestamp() });
      }
      const made: Txn[] = [];
      for (const [i, t] of news.entries()) {
        const ref = opId ? doc(db, "txns", `${opId}-${i}`) : doc(collection(db, "txns"));
        const full = makeTxn({ ...t, ...(billId ? { billId } : {}) }, ref.id);
        const { id: _id, createdAt: _c, ...data } = full;
        batch.set(ref, { ...clean(data), createdAt: serverTimestamp() });
        // Marker that the original was reversed (security rules use it to block double reversals)
        if (full.kind === "reversal" && full.reverses) batch.set(doc(db, "reversals", full.reverses), { by: m.phone });
        made.push(full);
      }
      try {
        await batch.commit();
      } catch (e) {
        // Retried after the first attempt went through: the bill is already there
        if (opId && bill && (await getDoc(doc(db, "bills", opId)).then((d) => d.exists(), () => false))) return made;
        throw e;
      }
      return made;
    },

    // ───── Monthly budget (budgets/{id} and what's under it) ─────
    watchBudgets(cb) {
      const m = need();
      const q = query(collection(db, "budgets"), where("members", "array-contains", m.phone));
      return onSnapshot(q, (s) => cb(s.docs.map((d) => {
        const x = d.data({ serverTimestamps: "estimate" }) as Data;
        return { ...(x as unknown as Budget), id: d.id, names: (x.names as Budget["names"]) ?? {}, createdAt: millis(x.createdAt) };
      })));
    },
    watchBudget(budgetId, cb) {
      need();
      const data: BudgetData = { salaries: [], categories: [], spends: [], moves: [] };
      // Wait until all four have answered once, so totals never show half-loaded
      const seen = new Set<keyof BudgetData>();
      const emit = (k: keyof BudgetData) => { seen.add(k); if (seen.size === 4) cb({ ...data }); };
      const under = (name: string) => collection(db, "budgets", budgetId, name);
      const read = <T,>(d: { id: string; data: (o: object) => unknown }) => {
        const x = d.data({ serverTimestamps: "estimate" }) as Data;
        return { ...(x as object), id: d.id, ...("createdAt" in x ? { createdAt: millis(x.createdAt) } : {}) } as T;
      };
      const since = prevMonthStart(Date.now());
      const subs = [
        onSnapshot(under("salaries"), (s) => { data.salaries = s.docs.map((d) => read<Salary>(d)); emit("salaries"); }),
        onSnapshot(under("categories"), (s) => { data.categories = s.docs.map((d) => read<Category>(d)); emit("categories"); }),
        // This month and last (for "what went to savings"); older spends aren't needed on screen
        onSnapshot(query(under("spends"), where("at", ">=", since)), (s) => { data.spends = s.docs.map((d) => read<Spend>(d)); emit("spends"); }),
        onSnapshot(under("moves"), (s) => { data.moves = s.docs.map((d) => read<Move>(d)); emit("moves"); }),
      ];
      return () => subs.forEach((u) => u());
    },
    async createBudget(name) {
      const m = need();
      const ref = doc(collection(db, "budgets"));
      const data = { name, members: [m.phone], names: { [m.phone]: myName }, owner: m.phone };
      await setDoc(ref, { ...data, createdAt: serverTimestamp() });
      return { ...data, id: ref.id, createdAt: Date.now() };
    },
    async addBudgetMember(budgetId, c) {
      need();
      const ref = doc(db, "budgets", budgetId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error("not-found");
        const b = snap.data() as Data;
        const members = (b.members as Phone[]) ?? [];
        if (members.includes(c.phone)) return;
        tx.update(ref, { members: [...members, c.phone], names: { ...((b.names as Data) ?? {}), [c.phone]: c.name } });
      });
    },
    async removeBudgetMember(budgetId, phone) {
      need();
      const ref = doc(db, "budgets", budgetId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const b = snap.data() as Data;
        const names = { ...((b.names as Record<Phone, string>) ?? {}) };
        delete names[phone];
        tx.update(ref, { members: ((b.members as Phone[]) ?? []).filter((p) => p !== phone), names });
      });
    },
    async leaveBudget(budgetId) {
      const m = need();
      const ref = doc(db, "budgets", budgetId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const b = snap.data() as Data;
        const members = ((b.members as Phone[]) ?? []).filter((p) => p !== m.phone);
        const names = { ...((b.names as Record<Phone, string>) ?? {}) };
        delete names[m.phone];
        tx.update(ref, { members, names });
      });
    },

    async addSalary(budgetId, x) {
      const m = need();
      const ref = doc(collection(db, "budgets", budgetId, "salaries"));
      const data = { ...x, owner: m.phone };
      await setDoc(ref, { ...data, createdAt: serverTimestamp() });
      return { ...data, id: ref.id, createdAt: Date.now() };
    },
    async updateSalary(budgetId, id, patch) {
      need();
      await updateDoc(doc(db, "budgets", budgetId, "salaries", id), clean(patch));
    },
    async deleteSalary(budgetId, id) {
      need();
      // Its categories go in the same batch (the rules read the salary as it was before)
      const cats = await getDocs(query(collection(db, "budgets", budgetId, "categories"), where("salaryId", "==", id)));
      const batch = writeBatch(db);
      cats.docs.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(db, "budgets", budgetId, "salaries", id));
      await batch.commit();
    },

    async addCategory(budgetId, c) {
      need();
      const ref = doc(collection(db, "budgets", budgetId, "categories"));
      await setDoc(ref, c);
      return { ...c, id: ref.id };
    },
    async updateCategory(budgetId, id, patch) {
      need();
      await updateDoc(doc(db, "budgets", budgetId, "categories", id), clean(patch));
    },
    async deleteCategory(budgetId, id) {
      need();
      await deleteDoc(doc(db, "budgets", budgetId, "categories", id));
    },

    async addSpend(budgetId, x, debt) {
      const m = need();
      const batch = writeBatch(db);
      const ref = doc(collection(db, "budgets", budgetId, "spends"));
      let link = {};
      if (debt) {
        const tref = doc(collection(db, "txns"));
        const { id: _id, createdAt: _c, ...t } = makeTxn(debt, tref.id);
        batch.set(tref, { ...clean(t), createdAt: serverTimestamp() });
        link = { debtTxnId: tref.id, debtAmount: debt.amount };
      }
      const data = { ...clean(x), ...link, by: m.phone, byName: myName };
      batch.set(ref, { ...data, createdAt: serverTimestamp() });
      await batch.commit();
      return { ...(data as Spend), id: ref.id };
    },
    async deleteSpend(budgetId, id) {
      need();
      await deleteDoc(doc(db, "budgets", budgetId, "spends", id));
    },
    async addMove(budgetId, mv) {
      const m = need();
      await setDoc(doc(collection(db, "budgets", budgetId, "moves")), { ...mv, by: m.phone, createdAt: serverTimestamp() });
    },

    async readReceipt(image, orders) {
      const call = httpsCallable<{ image: string; mediaType: string; orders?: { id: string; text: string }[] }, RawReceipt>(fns, "readReceipt", { timeout: 90_000 });
      const res = await call({ image: image.base64, mediaType: image.mediaType || "image/jpeg", orders });
      return res.data;
    },

    // Notifications come in phase 5 (docs/MOBILE-PLAN.md): @react-native-firebase/messaging + expo-notifications.
    async pushState(): Promise<PushState> { return "unsupported"; },
    async enablePush(): Promise<PushState> { return "unsupported"; },
  };
}
