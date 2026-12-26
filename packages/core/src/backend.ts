// The data contract shared by every client: web (Firebase JS SDK, demo) and mobile (@react-native-firebase).
// Platform-only types stay out of core: each client fills them in through the two type parameters.
import type { NewTxn, Txn } from "./ledger";
import type { Phone } from "./phone";
import type { RawReceipt } from "./receipt";
import type { BillExtras, BillItem } from "./split";
import type { Fils } from "./money";
import type { Budget, Category, Move, NewCategory, NewMove, NewSalary, NewSpend, Salary, Spend } from "./budget";

export type Unsub = () => void;

export interface Contact {
  phone: Phone;
  name: string;
  /** Their CliQ alias, so I can send them money. */
  cliq?: string;
  /** A name-only friend who was later given this number (hidden from lists). */
  movedTo?: Phone;
}

export interface Bill {
  id: string;
  restaurant: string;
  payer: Phone;
  items: BillItem[];
  eaters: Record<string, Phone[]>;
  extras: BillExtras;
  shares: Record<Phone, Fils>;
  total: Fils;
  /** Set for operations that aren't a restaurant bill (see core/operation.ts). */
  kind?: "gift" | "trip" | "shared";
  /** Gifts only: who it's for (a name; not a party to any entry). */
  recipient?: string;
  createdBy: Phone;
  parties: Phone[];
  createdAt: number;
}

export type NewBill = Omit<Bill, "id" | "createdAt" | "parties" | "createdBy">;

export interface Group {
  id: string;
  name: string;
  emoji: string;
  members: Phone[];
  /** Display name of each member, as they or the person who added them wrote it. */
  names: Record<Phone, string>;
  createdBy: Phone;
  createdAt: number;
}

/** Someone who opened a group's invite link and waits for its admin to let them in. */
export interface JoinRequest {
  id: string;
  groupId: string;
  /** Copied from the group, so the person waiting still sees what they asked to join. */
  groupName: string;
  groupEmoji: string;
  phone: Phone;
  name: string;
  /** Who decides (see `groupAdmin` in core/invite.ts). */
  admin: Phone;
  createdAt: number;
}

/** A note under a transaction, visible to both of its parties. */
export interface TxnComment {
  id: string;
  txnId: string;
  by: Phone;
  byName: string;
  text: string;
  parties: Phone[];
  createdAt: number;
}

/** A group order: who wants what, before the bill arrives. Prices come from the bill later. */
export interface Order {
  id: string;
  groupId: string;
  title: string;
  /** What each person ordered, by phone. */
  lines: Record<Phone, string>;
  parties: Phone[];
  createdBy: Phone;
  createdAt: number;
  status: "open" | "done";
  /** "outing": each line is what that person paid, split equally among those who came. */
  kind?: "outing";
}

export interface PhoneSignIn {
  confirm(code: string): Promise<void>;
}

export type PushState = "granted" | "denied" | "default" | "unsupported" | "needsInstall";

/**
 * `SignInHost`: what phone sign-in needs from the screen (web: the element that holds the reCAPTCHA; mobile: nothing).
 * `ReceiptImage`: the photo of a bill as the platform has it (web: Blob; mobile: a file URI).
 */
export interface Backend<SignInHost = void, ReceiptImage = unknown> {
  mode: "demo" | "firebase" | "native";
  /** null = signed out; name === null = signed in but hasn't set a name yet. */
  onAuth(cb: (u: { phone: Phone; name: string | null; cliq?: string } | null) => void): Unsub;
  startPhoneSignIn(phone: Phone, host: SignInHost): Promise<PhoneSignIn>;
  saveName(name: string): Promise<void>;
  /** My own CliQ alias ("" removes it); added to reminders so friends can pay me. */
  saveMyCliq(alias: string): Promise<void>;
  signOut(): Promise<void>;

  watchContacts(cb: (c: Contact[]) => void): Unsub;
  saveContact(c: Contact): Promise<void>;
  /** Returns the user's display name if this number has an account. */
  lookupUser(phone: Phone): Promise<{ name: string } | null>;

  watchGroups(cb: (g: Group[]) => void): Unsub;
  createGroup(name: string, emoji: string): Promise<Group>;
  /** Adds someone (by phone) to a group I'm in. */
  addGroupMember(groupId: string, c: Contact): Promise<void>;
  /** I leave: the group stays for the others. Entries already recorded stay as they are. */
  leaveGroup(groupId: string): Promise<void>;
  /** The group's creator takes someone out. Their entries stay. */
  removeGroupMember(groupId: string, phone: Phone): Promise<void>;
  /** Forget a saved contact (only offered when there are no entries with them). */
  deleteContact(phone: Phone): Promise<void>;
  /** Only whoever created it (or the last one in it): the group goes for everyone. Entries stay. */
  deleteGroup(groupId: string): Promise<void>;
  /** Group details from an invite link, before joining. null = link is wrong. */
  getGroup(groupId: string): Promise<Group | null>;
  /** Asks to join a group from its invite link. Asking twice keeps the first request. */
  requestJoin(groupId: string): Promise<void>;
  /** Requests waiting for my decision, and my own that are still waiting. */
  watchJoinRequests(cb: (r: JoinRequest[]) => void): Unsub;
  /** The admin lets them in: adds them to the group and clears the request, together. */
  approveJoin(r: JoinRequest): Promise<void>;
  /** The admin turns a request down, or the person who sent it takes it back. */
  removeJoinRequest(r: JoinRequest): Promise<void>;

  /** Every comment on entries I'm a party to. */
  watchComments(cb: (c: TxnComment[]) => void): Unsub;
  addComment(txn: Txn, text: string): Promise<void>;

  watchOrders(cb: (o: Order[]) => void): Unsub;
  createOrder(group: Group, title: string, kind?: "outing"): Promise<Order>;
  setOrderLine(orderId: string, phone: Phone, text: string): Promise<void>;
  closeOrder(orderId: string): Promise<void>;
  renameOrder(orderId: string, title: string): Promise<void>;

  watchTxns(cb: (t: Txn[]) => void): Unsub;
  /** Writes entries (and optionally their bill) in one atomic batch. */
  /**
   * `opId`: a stable id for this submission. Retrying with the same id after a
   * network failure doesn't record it twice.
   */
  addTxns(txns: NewTxn[], bill?: NewBill, opId?: string): Promise<Txn[]>;

  /** `orders`: what each person ordered (short ids), so the reader can say who had each item. */
  readReceipt(image: ReceiptImage, orders?: { id: string; text: string }[]): Promise<RawReceipt>;

  pushState(): Promise<PushState>;
  enablePush(): Promise<PushState>;
}

/** Everything inside one budget, live. Spends from the start of last month on. */
export interface BudgetData {
  salaries: Salary[];
  categories: Category[];
  spends: Spend[];
  moves: Move[];
}

/**
 * The monthly budget (docs/SPEC.md). Mobile only for now, so it sits beside `Backend` rather
 * than in it. Layout: budgets/{id} with salaries, categories, spends and moves under it.
 */
export interface BudgetBackend {
  watchBudgets(cb: (b: Budget[]) => void): Unsub;
  watchBudget(budgetId: string, cb: (d: BudgetData) => void): Unsub;
  createBudget(name: string): Promise<Budget>;
  /** Owner only. */
  addBudgetMember(budgetId: string, c: Contact): Promise<void>;
  /** Owner only. Their salaries and spends stay. */
  removeBudgetMember(budgetId: string, phone: Phone): Promise<void>;
  /** A member leaves; the budget stays for the others. */
  leaveBudget(budgetId: string): Promise<void>;

  addSalary(budgetId: string, s: NewSalary): Promise<Salary>;
  /** Its owner only. */
  updateSalary(budgetId: string, id: string, patch: Partial<NewSalary>): Promise<void>;
  /** Its owner only. Takes its categories with it; spends already recorded stay. */
  deleteSalary(budgetId: string, id: string): Promise<void>;

  /** The salary's owner only. */
  addCategory(budgetId: string, c: NewCategory): Promise<Category>;
  updateCategory(budgetId: string, id: string, patch: Partial<Omit<NewCategory, "salaryId">>): Promise<void>;
  deleteCategory(budgetId: string, id: string): Promise<void>;

  /**
   * Any member. With `debt`, part of it becomes a debt on a friend, written in the same batch
   * (the debt's id is saved on the spend so paying it back gives the money back to the category).
   */
  addSpend(budgetId: string, s: NewSpend, debt?: NewTxn): Promise<Spend>;
  /** Whoever recorded it only. */
  deleteSpend(budgetId: string, id: string): Promise<void>;

  /** The salary's owner only: covers an overspent category for one month. */
  addMove(budgetId: string, m: NewMove): Promise<void>;
}
