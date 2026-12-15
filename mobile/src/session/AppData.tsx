// Live data for the signed-in user, shared by every screen (the mobile twin of the web's AppContext).
import type { Contact, Group, Order } from "@daftarna/core/backend";
import { buildFriends, type Friend } from "@daftarna/core/friends";
import { STRINGS, type Strings } from "@daftarna/core/i18n";
import type { Txn } from "@daftarna/core/ledger";
import { isLocalId, type Phone } from "@daftarna/core/phone";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, Text, ToastAndroid, View } from "react-native";

import type { NativeBackend } from "@/data/nativeBackend";
import { colors } from "@/theme";

export interface AppData {
  t: Strings;
  backend: NativeBackend;
  me: Phone;
  myName: string;
  myCliq: string;
  contacts: Contact[];
  txns: Txn[];
  groups: Group[];
  orders: Order[];
  friends: Friend[];
  /** False until the first snapshot of debts arrives. */
  ready: boolean;
  /** true = has the app, false = doesn't, null = not known yet. */
  registered: (p: Phone) => boolean | null;
  toast: (text: string) => void;
}

const Ctx = createContext<AppData | null>(null);

export function useApp(): AppData {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppDataProvider");
  return v;
}

export function AppDataProvider({ backend, me, myName, myCliq, children }: {
  backend: NativeBackend; me: Phone; myName: string; myCliq: string; children: ReactNode;
}) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [txns, setTxns] = useState<Txn[] | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reg, setReg] = useState<Record<Phone, boolean>>({});
  const [toastText, setToastText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const a = backend.watchContacts(setContacts);
    const b = backend.watchTxns(setTxns);
    const c = backend.watchGroups(setGroups);
    const d = backend.watchOrders(setOrders);
    return () => { a(); b(); c(); d(); };
  }, [backend, me]);

  const friends = useMemo(() => buildFriends(me, contacts, txns ?? [], groups), [me, contacts, txns, groups]);

  // Who has the app: decides whether a reminder goes by WhatsApp or they already get a notification
  const asked = useRef(new Set<Phone>());
  useEffect(() => {
    for (const f of friends) {
      if (asked.current.has(f.phone)) continue;
      asked.current.add(f.phone);
      if (isLocalId(f.phone)) continue; // name only: never on the app (answered in `registered`)
      backend.lookupUser(f.phone)
        .then((u) => setReg((r) => ({ ...r, [f.phone]: !!u })))
        .catch(() => asked.current.delete(f.phone));
    }
  }, [backend, friends]);

  const toast = useCallback((text: string) => {
    if (Platform.OS === "android") { ToastAndroid.show(text, ToastAndroid.SHORT); return; }
    if (timer.current) clearTimeout(timer.current);
    setToastText(text);
    timer.current = setTimeout(() => setToastText(null), 2200);
  }, []);

  const value = useMemo<AppData>(() => ({
    t: STRINGS.jo, backend, me, myName, myCliq, contacts, txns: txns ?? [], groups, orders, friends,
    ready: txns !== null,
    registered: (p) => (isLocalId(p) ? false : p in reg ? reg[p] : null),
    toast,
  }), [backend, me, myName, myCliq, contacts, txns, groups, orders, friends, reg, toast]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {toastText && (
        <View pointerEvents="none" style={s.toastWrap}>
          <Text style={s.toast} accessibilityLiveRegion="polite">{toastText}</Text>
        </View>
      )}
    </Ctx.Provider>
  );
}

const s = StyleSheet.create({
  toastWrap: { position: "absolute", bottom: 96, left: 20, right: 20, alignItems: "center" },
  toast: {
    backgroundColor: colors.text, color: "#FFFFFF", paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: 12, fontSize: 15, overflow: "hidden",
  },
});
