import { createContext, useContext } from "react";
import type { Txn } from "@daftarna/core/ledger";
import type { Phone } from "@daftarna/core/phone";
import type { Backend, Contact, Group, JoinRequest, Order, TxnComment } from "../data/backend";
import type { Friend } from "@daftarna/core/friends";

export interface AppCtx {
  backend: Backend;
  me: Phone;
  myName: string;
  /** My CliQ alias, "" if I haven't added one. */
  myCliq: string;
  contacts: Contact[];
  txns: Txn[];
  friends: Friend[];
  groups: Group[];
  comments: TxnComment[];
  orders: Order[];
  /** Join requests: waiting for my approval, and my own. */
  joinRequests: JoinRequest[];
  toast: (text: string) => void;
  /** Whether this number has the app (null = not known yet). */
  registered: (p: Phone) => boolean | null;
}

export const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("no app ctx");
  return c;
};
