// Notification and message text (WhatsApp/SMS). Shared by the app and Cloud Functions.
// Messages a friend reads (reminder, balance, statement) use light Jordanian Arabic;
// amounts stay in Latin digits so they can be copied into a bank app.
import { formatJodLatin, type Fils } from "./money";
import type { Phone } from "./phone";
import { signedFor, type Txn } from "./ledger";
import { LOCALE } from "./locale";
import { lastOwedReason, type Friend } from "./friends";

const j = (f: Fils) => `${formatJodLatin(f)} د.أ`;

/** Kept so older callers still type-check; every dialect now reads the same. */
export type Dialect = "jo" | "eg";

/** Balance line from the viewer's perspective. */
function balanceLine(balance: Fils, otherName?: string): string {
  if (balance === 0) return "خالصين ✓";
  if (otherName) return balance > 0 ? `لك عند ${otherName} ${j(balance)}` : `عليك لـ${otherName} ${j(-balance)}`;
  return balance > 0 ? `لك عنده ${j(balance)}` : `عليك له ${j(-balance)}`;
}

/** Describes an entry to the other party (the notification recipient, `viewer`). */
function describeForOther(t: Txn, viewer: Phone, place: string | undefined, otherName?: string): string {
  const who = t.createdByName || "صديقك";
  const note = t.note ? `، ${t.note}` : "";
  const a = j(t.amount);
  const viewerOwes = t.debtor === viewer;
  // Someone recorded a share between two other people (e.g. a gift Ahmad paid for): say who the other side is
  const thirdParty = t.createdBy !== t.creditor && t.createdBy !== t.debtor;
  if (thirdParty && t.kind === "split") {
    const other = otherName || "الدافع";
    return viewerOwes
      ? `سجّل ${who} عليك ${a} لـ${other}${place ? `، ${place}` : note}`
      : `سجّل ${who} لك ${a} على ${otherName || "أحد المشاركين"}${place ? `، ${place}` : note}`;
  }
  switch (t.kind) {
    case "split":
      return viewerOwes
        ? `أضاف ${who} عليك ${a}${place ? `، ${place}` : note}`
        : `أضاف ${who} لك ${a}${place ? `، ${place}` : note}`;
    case "settle":
      return `سوّى ${who} الحساب بينكما (${a})`;
    case "reversal":
      return `ألغى ${who} قيدًا بقيمة ${a}${t.note ? `، ${t.note.replace(/^إلغاء: /, "")}` : ""}`;
    // The creditor is whoever paid. If the viewer owes, the author paid them; otherwise the viewer paid the author.
    case "repay":
      if (t.pays) return viewerOwes ? `سجّل ${who} أنه دفع لك ${a}${note}` : `سجّل ${who} أنك دفعت له ${a}${note}`;
      return viewerOwes ? `سجّل ${who} أنه دفع عنك ${a}${note}` : `سجّل ${who} أنك دفعت عنه ${a}${note}`;
    case "paidFor":
      return viewerOwes ? `سجّل ${who} أنه دفع عنك ${a}${note}` : `سجّل ${who} أنك دفعت عنه ${a}${note}`;
    case "lend":
    default:
      return viewerOwes ? `سجّل ${who} أنه أقرضك ${a}${note}` : `سجّل ${who} أنك أقرضته ${a}${note}`;
  }
}

/** Full notification text, including the recipient's new balance. */
export function notificationText(t: Txn, viewer: Phone, balanceAfter: Fils, place?: string, _d: Dialect = "jo", otherName?: string): string {
  return `${describeForOther(t, viewer, place, otherName)}. ${balanceLine(balanceAfter, otherName)}`;
}

/** The app's address, added under every message so the friend can open their account. */
export const APP_URL = "https://daftarna-99fad.web.app";
const footer = `\n\n📒 دفترنا: ${APP_URL}`;

/**
 * For a friend without the app: who sent this and how to make it stop.
 * The message goes from the sender's own phone, so stopping means telling them.
 */
export function fromFriendLine(fromName: string): string {
  const who = fromName.trim() || "صديقك";
  return `ℹ️ هاي الرسالة من ${who} عبر دفترنا، دفتر ديون صغير بين الأصحاب. إذا ما بدك رسائل زي هاي، احكي لـ${who} وبتوقف.`;
}

/** Options for a message to a friend. */
export interface FriendMsgOpts {
  /** Set when the friend doesn't have the app: adds who sent it and how to stop it. */
  fromName?: string;
}

const withFooter = (body: string, o: FriendMsgOpts = {}) =>
  `${body}${o.fromName !== undefined ? `\n\n${fromFriendLine(o.fromName)}` : ""}${footer}`;

/** Message to a friend about one entry (WhatsApp or SMS). Short lines, the total last, then the app link. */
export function waTxnMessage(t: Txn, me: Phone, otherName: string, balanceAfterForMe: Fils, _d: Dialect = "jo", opts: FriendMsgOpts = {}): string {
  const a = j(t.amount);
  const what = t.note ? t.note.replace(/^إلغاء: /, "") : "";
  const mine = signedFor(t, me) > 0; // the entry is in my favour: they owe me for it
  let line: string;
  if (t.pays) {
    // "تم الدفع" for one entry
    const item = what.replace(/^سداد: /, "");
    line = mine
      ? `دفعت لك ${a} سدادًا لـ«${item}» ✅`
      : `استلمت منك ${a} سدادًا لـ«${item}»، شكرًا لك 🙏`;
    return withFooter(`مرحبًا ${otherName} 👋\n${line}\n${balanceForThem(balanceAfterForMe)}`, opts);
  }
  switch (t.kind) {
    case "split":
      // A restaurant bill's note starts with "فاتورة"; other operations (gift, trip…) carry their own name
      line = !what || what.startsWith("فاتورة")
        ? `حصتك من الفاتورة${what ? ` (${what})` : ""}: ${a}`
        : `حصتك من «${what}»: ${a}`;
      break;
    case "settle":
      line = `تمت تسوية الحساب بيننا (${a}) ✅`;
      break;
    case "reversal":
      line = `ألغيت قيدًا سُجّل بالخطأ${what ? `: ${what}` : ""} (${a})`;
      break;
    case "lend":
      line = mine ? `أقرضتك ${a}${what ? ` مقابل: ${what}` : ""}` : `أقرضتني ${a}${what ? ` مقابل: ${what}` : ""}، شكرًا لك 🙏`;
      break;
    default:
      line = mine
        ? `دفعت عنك ${a}${what ? ` مقابل: ${what}` : ""}`
        : `دفعت عني ${a}${what ? ` مقابل: ${what}` : ""}، شكرًا لك 🙏`;
  }
  return withFooter(`مرحبًا ${otherName} 👋\n${line}\n${balanceForThem(balanceAfterForMe)}`, opts);
}

/** The balance phrased from the friend's side (the opposite of mine). */
function balanceForThem(balanceForMe: Fils): string {
  if (balanceForMe === 0) return "خالصين ✓";
  return balanceForMe > 0 ? `👈 المجموع اللي عليك: ${j(balanceForMe)}` : `👈 إلك عندي: ${j(-balanceForMe)}`;
}

export interface ReminderOpts extends FriendMsgOpts {
  /** My CliQ alias, so they can pay straight away. */
  cliq?: string;
  /** What the newest open debt was for («عشاء الخميس»). */
  reason?: string;
}

/** A gentle reminder: the amount, what it was for, no pressure, and where to pay. */
export function waReminder(otherName: string, balanceForMe: Fils, o: ReminderOpts = {}): string {
  const reason = o.reason?.replace(/^(إلغاء|سداد): /, "").trim();
  const lines = [
    `مرحبا ${otherName} 🌷`,
    `بس للتذكير: باقي عليك ${j(balanceForMe)}${reason ? ` من «${reason}»` : ""}.`,
    "على راحتك 🙏",
  ];
  if (o.cliq) lines.push(`CliQ: ${o.cliq}`);
  return withFooter(lines.join("\n"), o);
}

/**
 * The reminder for one friend who owes me: the newest open debt's reason, my CliQ,
 * and, when they may not have the app (`hasApp` not true), who sent it and how to stop it.
 */
export function reminderFor(f: Friend, me: Phone, myName: string, myCliq: string, hasApp: boolean | null): string {
  return waReminder(f.name, f.balance, {
    cliq: myCliq,
    reason: lastOwedReason(f, me),
    ...(hasApp === true ? {} : { fromName: myName }),
  });
}

const dfmt = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", year: "numeric" });

/** Full account statement. */
export function waStatement(txns: Txn[], me: Phone, otherName: string, myName: string, _d: Dialect = "jo"): string {
  const rows = [...txns].sort((a, b) => a.createdAt - b.createdAt).map((t) => {
    // From the friend's side: an entry in my favour is on them
    const side = signedFor(t, me) > 0 ? "عليك" : "إلك";
    return `• ${dfmt.format(t.createdAt)}: ${side} ${j(t.amount)}${t.note ? `، ${t.note}` : ""}`;
  });
  const bal = txns.reduce((s, t) => s + signedFor(t, me), 0);
  return [
    `كشف الحساب بين ${myName} و${otherName}`,
    ...(rows.length ? rows : ["ما في ديون مسجّلة"]),
    "──────",
    balanceForThem(bal),
  ].join("\n") + footer;
}

/** Notification for a new comment on an entry. */
export function commentText(byName: string, text: string, note: string, _d: Dialect = "jo"): string {
  const who = byName || "صديقك";
  const on = note ? ` على «${note}»` : "";
  const short = text.length > 120 ? `${text.slice(0, 117)}…` : text;
  return `💬 ${who}${on}: ${short}`;
}

/** Tells a group's admin that someone opened the invite link and asks to join. */
export function joinRequestText(name: string, group: string): string {
  return `طلب انضمام إلى «${group}» من ${name || "صديقك"}`;
}

/** Outing result for one attendee. `net` is from their side: positive = they're owed. */
export function waOutingMessage(otherName: string, title: string, total: Fils, share: Fils, paid: Fils, net: Fils): string {
  const lines = [
    `مرحبًا ${otherName} 👋`,
    `حسبة ${title} 🏕️`,
    `المجموع: ${j(total)} — حصة كل شخص: ${j(share)}`,
    `دفعت: ${j(paid)}`,
    net === 0 ? "خالصين ✓" : net > 0 ? `👈 لك: ${j(net)} وسأحوّلها لك` : `👈 عليك: ${j(-net)}`,
  ];
  return lines.join("\n") + footer;
}
