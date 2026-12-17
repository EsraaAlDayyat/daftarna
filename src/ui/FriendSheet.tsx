import { useEffect, useMemo, useRef, useState } from "react";
import { findDuplicateDebt } from "@daftarna/core/activity";
import {
  isDebtItem, manualTxn, moveToPhone, paidStates, reversalOf, reversedIds, settlementFor, signedFor, type ManualAction, type Txn,
} from "@daftarna/core/ledger";
import { reminderFor, waStatement, waTxnMessage } from "@daftarna/core/messages";
import { jod, parseJod } from "@daftarna/core/money";
import { displayPhone, isLocalId, normalizePhone, smsLink, waLink, type Phone } from "@daftarna/core/phone";
import { getNotifyVia } from "./notifyPref";
import { useApp } from "./AppContext";
import { Sheet } from "./Sheet";
import { Avatar } from "./Avatar";
import { Bell, FileText, Handshake, Pencil, Plus, WhatsApp } from "./icons";
import { IconTile } from "./IconTile";
import { PayToggle } from "./PayToggle";
import { MoreMenu } from "./MoreMenu";
import { normalizeCliq } from "@daftarna/core/cliq";
import { balanceAfter } from "@daftarna/core/friends";
import { dateLabel } from "./util";
import { openStatement } from "./statement";
import { useDialect, type Strings } from "./i18n";

// Two clear choices: money they owe me, or money I owe them
const actions = (s: Strings): { id: ManualAction; label: string; hint: string }[] => [
  { id: "iLentHim", label: s.theyOweMeTab, hint: s.theyOweMeHint },
  { id: "hePaidMe", label: s.iOweThemTab, hint: s.iOweThemHint },
];

function chipFor(t: Txn, me: Phone, s: Strings): { text: string; cls: string } {
  const mine = signedFor(t, me) > 0;
  if (t.kind === "split") return { text: !t.note || t.note.startsWith("فاتورة") ? s.chipBill : s.chipShared, cls: mine ? "p" : "o" };
  if (t.kind === "settle") return { text: s.chipSettle, cls: "" };
  if (t.pays) return { text: s.chipPayment, cls: "" };
  if (t.kind === "reversal") return { text: s.chipCancel, cls: "" };
  return mine ? { text: s.theyOweMeTab, cls: "p" } : { text: s.iOweThemTab, cls: "o" };
}

type Panel = null | { kind: "sent"; txn: Txn } | { kind: "dup"; txn: Txn } | { kind: "settle" } | { kind: "undo"; txn: Txn } | { kind: "share" } | { kind: "addPhone" } | { kind: "rename" } | { kind: "cliq" };

export function FriendSheet({ phone, onClose, onOpenFriend, startAction }: {
  phone: Phone; onClose: () => void; onOpenFriend?: (p: Phone) => void;
  /** Opened to record a debt (after picking the person): a small amount form comes first, with this side preset. */
  startAction?: ManualAction;
}) {
  const { friends, me, myName, myCliq, backend, toast, registered, comments, contacts } = useApp();
  const [openThread, setOpenThread] = useState<string | null>(null);
  const { t: s, dialect } = useDialect();
  const ACTIONS = actions(s);
  const f = friends.find((x) => x.phone === phone);
  const [action, setAction] = useState<ManualAction>(startAction ?? "iLentHim");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [newName, setNewName] = useState("");
  const [cliqIn, setCliqIn] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const voided = useMemo(() => reversedIds(f?.txns ?? []), [f?.txns]);
  const paid = useMemo(() => paidStates(f?.txns ?? []), [f?.txns]);
  // The entry form opens on its own only for a new friend; otherwise the lists come first
  const [showForm, setShowForm] = useState(() => !!startAction || !(f?.txns.length));
  // Quick entry: only the amount form until the debt is saved, then the person's full page
  const [quick, setQuick] = useState(!!startAction);
  // Opened to record a debt: the cursor waits in the amount, nothing else to tap first
  const amountRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!startAction) return;
    const el = amountRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: "center" });
  }, [startAction]);

  if (!f) return null;
  const reg = registered(phone);
  const cls = f.balance > 0 ? "pos" : f.balance < 0 ? "neg" : "zero";

  /** Friends without the app hear about every entry, added or paid back: WhatsApp or SMS opens with the words ready. */
  const local = isLocalId(phone);

  /** A name-only friend gets a number: open debts move to it and they become a regular friend. */
  async function addPhone(e: React.FormEvent) {
    e.preventDefault();
    const p = normalizePhone(newPhone);
    if (!p) { toast(s.badPhone); return; }
    if (p === me) { toast(s.thatsYou); return; }
    setBusy(true);
    try {
      const cliq = contacts.find((c) => c.phone === phone)?.cliq;
      const existing = contacts.find((c) => c.phone === p);
      await backend.saveContact({ phone: p, name: existing?.name ?? f!.name, ...(cliq && !existing?.cliq ? { cliq } : {}) });
      const moves = moveToPhone(f!.txns, phone, p, me, myName, displayPhone(p));
      if (moves.length) await backend.addTxns(moves);
      await backend.saveContact({ phone, name: f!.name, movedTo: p });
      toast(s.phoneAdded(f!.name));
      onOpenFriend?.(p);
    } catch { toast(s.tryAgain); }
    finally { setBusy(false); }
  }
  function tellThem(t: Txn) {
    if (reg === true || local) return; // in-app notification, or a name-only friend with no number
    const via = getNotifyVia();
    if (via === "ask") return; // the panel offers both
    const msg = waTxnMessage(t, me, f!.name, balanceAfter([...f!.txns, t], me), dialect, { fromName: myName });
    if (via === "sms") {
      // A hook for the tutorial recorder, which can't open the SMS app
      const hook = (window as unknown as { __daftarnaOpenSms?: (url: string, msg: string) => void }).__daftarnaOpenSms;
      if (hook) hook(smsLink(phone, msg), msg);
      else location.href = smsLink(phone, msg);
    }
    else window.open(waLink(phone, msg), "_blank", "noopener");
  }

  async function record(e: React.FormEvent | null, sure = false) {
    e?.preventDefault();
    const fils = parseJod(amount);
    if (!fils || fils <= 0) { setErr(s.amountMissing); return; }
    const draft = manualTxn(action, me, phone, fils, note.trim(), myName);
    // The other person may have recorded the same debt already: ask before saving it twice
    if (!sure) {
      const dup = findDuplicateDebt(f!.txns, draft);
      if (dup) { setErr(""); setPanel({ kind: "dup", txn: dup }); return; }
    }
    setErr(""); setBusy(true);
    if (panel?.kind === "dup") setPanel(null);
    try {
      const [t] = await backend.addTxns([draft]);
      setAmount(""); setNote("");
      // Only ask in-page when the setting says "ask"; otherwise the message already opened
      if (reg !== true && !local && getNotifyVia() === "ask") setPanel({ kind: "sent", txn: t });
      tellThem(t);
      toast(s.recorded);
      // After a quick entry the person's page opens with the new debt on top, form folded away
      if (quick) { setQuick(false); setShowForm(false); }
    } catch { setErr(s.saveFailed); }
    finally { setBusy(false); }
  }

  async function settle() {
    const st = settlementFor(f!.balance, me, phone, myName);
    if (!st) return;
    setBusy(true);
    try {
      const [t] = await backend.addTxns([st]);
      // Only ask in-page when the setting says "ask"; otherwise the message already opened
      if (reg !== true && !local && getNotifyVia() === "ask") setPanel({ kind: "sent", txn: t });
      tellThem(t);
      toast(s.nowSettled);
    } catch { toast(s.saveFailed); }
    finally { setBusy(false); }
  }

  async function undo(t: Txn) {
    setBusy(true);
    try {
      const [r] = await backend.addTxns([reversalOf(t, me, myName)]);
      // Only ask in-page when the setting says "ask"; otherwise the message already opened
      if (reg !== true && !local && getNotifyVia() === "ask") setPanel({ kind: "sent", txn: r });
      tellThem(r);
      toast(s.struck);
    } catch { toast(s.tryAgain); }
    finally { setBusy(false); }
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    await backend.saveContact({ phone, name: newName.trim() });
    setPanel(null);
    toast(s.saved);
  }

  const cliq = contacts.find((c) => c.phone === phone)?.cliq ?? "";
  async function saveCliq(e: React.FormEvent) {
    e.preventDefault();
    const v = cliqIn.trim() ? normalizeCliq(cliqIn) : "";
    if (v === null) { toast(s.badCliq); return; }
    try { await backend.saveContact({ phone, name: f!.name, cliq: v }); setPanel(null); toast(s.saved); }
    catch { toast(s.tryAgain); }
  }
  async function copyCliq() {
    try { await navigator.clipboard.writeText(cliq); toast(s.cliqCopied); } catch { /* */ }
  }

  const sentMsg = panel?.kind === "sent"
    ? waTxnMessage(panel.txn, me, f.name, balanceAfter(f.txns.some((x) => x.id === panel.txn.id) ? f.txns : [...f.txns, panel.txn], me), dialect, reg === true ? {} : { fromName: myName })
    : "";
  const statement = waStatement(f.txns, me, f.name, myName, dialect);

  const entryForm = (
    <form onSubmit={record} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="seg two" role="group" aria-label={s.newDebt}>
        {ACTIONS.map((a) => (
          <button type="button" key={a.id} aria-pressed={action === a.id} onClick={() => setAction(a.id)}>
            {a.label}<small>{a.hint}</small>
          </button>
        ))}
      </div>
      <div className="form">
        <div>
          <label className="l" htmlFor="amt">{s.amount} ({s.jod})</label>
          <input id="amt" ref={amountRef} inputMode="decimal" dir="ltr" value={amount} placeholder="0.000"
            onChange={(e) => { setAmount(e.target.value); if (panel?.kind === "dup") setPanel(null); }} />
        </div>
        <div>
          <label className="l" htmlFor="nt">{s.note}</label>
          <input id="nt" value={note} onChange={(e) => setNote(e.target.value)} placeholder={s.notePh} maxLength={80} />
        </div>
      </div>
      {panel?.kind === "dup" && (
        <div className="confirm calm" role="alertdialog" aria-label={s.dupSame}>
          <span>{s.dupBy(
            panel.txn.createdBy === me ? null : panel.txn.createdByName || f.name,
            jod(panel.txn.amount), panel.txn.note, dateLabel(panel.txn.createdAt, s),
          )}</span>
          <div className="actions">
            <button type="button" className="btn" onClick={() => { setPanel(null); setAmount(""); setNote(""); toast(s.dupSkipped); }}>{s.dupSame}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => record(null, true)}>{s.dupNew}</button>
          </div>
        </div>
      )}
      {err && <p className="err">{err}</p>}
      <button className={`btn big ${action === "hePaidMe" ? "owe" : "paid"}`} disabled={busy || panel?.kind === "dup"}>
        {s.recordIt}
      </button>
    </form>
  );

  if (quick) {
    return (
      <Sheet title={f.name} onClose={onClose} lead={<Avatar name={f.name} id={phone} size={48} />}>
        {f.balance !== 0 && (
          <p className="muted quick-bal">
            {f.balance > 0 ? s.owesMe(f.name) : s.iOweThem(f.name)} <b className={`num ${cls}`}>{jod(Math.abs(f.balance))}</b>
          </p>
        )}
        {entryForm}
      </Sheet>
    );
  }

  return (
    <Sheet title={f.name} onClose={onClose} lead={<Avatar name={f.name} id={phone} size={48} />}>
      <div className="muted" style={{ marginTop: -10, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        {local ? <>
          <span>{s.nameOnly}</span>
          <button className="link-btn" onClick={() => { setNewPhone(""); setPanel({ kind: "addPhone" }); }}>＋ {s.addPhoneLink}</button>
        </> : <>
          <span dir="ltr">{displayPhone(phone)}</span>
          <span>{reg ? `· ${s.hasApp(f.name)}` : reg === false ? `· ${s.noApp(f.name)}` : ""}</span>
        </>}
        <button className="link-btn" onClick={() => { setNewName(f.name); setPanel({ kind: "rename" }); }}>
          {f.saved ? s.rename : s.saveFriend}
        </button>
        {!cliq && panel?.kind !== "cliq" && (
          <button className="link-btn" onClick={() => { setCliqIn(""); setPanel({ kind: "cliq" }); }}>+ CliQ</button>
        )}
      </div>

      {panel?.kind === "rename" && (
        <form className="confirm calm" onSubmit={rename}>
          <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} aria-label={s.name} maxLength={40} />
          <div className="actions"><button className="btn">{s.save}</button><button type="button" className="btn ghost" onClick={() => setPanel(null)}>{s.no}</button></div>
        </form>
      )}

      <div className="big-bal">
        <div className="lbl">{cls === "pos" ? s.owesMe(f.name) : cls === "neg" ? s.iOweThem(f.name) : s.balance}</div>
        <div className={`amt num ${cls}`}>{jod(Math.abs(f.balance))}</div>
      </div>

      {panel?.kind === "cliq" ? (
        <form className="cliq-card" onSubmit={saveCliq}>
          <span className="cliq-logo" aria-hidden="true">CliQ</span>
          <input autoFocus dir="ltr" value={cliqIn} onChange={(e) => setCliqIn(e.target.value)} placeholder={s.cliqPh} aria-label={s.cliqOf(f.name)} maxLength={20} />
          <button className="btn small">{s.save}</button>
        </form>
      ) : cliq ? (
        <div className={`cliq-card ${f.balance < 0 ? "due" : ""}`}>
          <span className="cliq-logo" aria-hidden="true">CliQ</span>
          <span className="who">
            <b dir="ltr">{cliq}</b>
            <span className="muted">{f.balance < 0 ? s.cliqPayHint(jod(-f.balance)) : s.cliqOf(f.name)}</span>
          </span>
          <button className="btn small" onClick={copyCliq}>{s.copy}</button>
          <button className="icon-btn" onClick={() => { setCliqIn(cliq); setPanel({ kind: "cliq" }); }} aria-label={s.editCliq}><Pencil /></button>
        </div>
      ) : null}

      {panel?.kind === "sent" && (
        <div className="notice">
          <div>
            <b>{reg ? s.notified(f.name) : s.tellOnWa(f.name)}</b>
            <div className="msg">{sentMsg}</div>
          </div>
          <div className="actions">
            <a className={`btn ${reg ? "ghost" : "wa"}`} href={waLink(phone, sentMsg)} target="_blank" rel="noopener" onClick={() => setPanel(null)}><WhatsApp />{s.sendWa}</a>
            {!reg && <a className="btn ghost" href={smsLink(phone, sentMsg)} onClick={() => setPanel(null)}><span aria-hidden="true">💬</span> {s.sendSms}</a>}
            <button className="btn ghost" onClick={() => setPanel(null)}>{s.ok}</button>
          </div>
        </div>
      )}

      {f.txns.length > 0 && (
        <div className="tiles">
          <IconTile primary icon={<Plus />} label={s.newDebtBtn} expanded={showForm} onClick={() => setShowForm(!showForm)} />
          {f.balance !== 0 && <IconTile icon={<Handshake />} label={s.settleShort} onClick={() => setPanel({ kind: "settle" })} />}
          {f.balance > 0 && !local && <IconTile icon={<Bell />} label={s.remind} href={waLink(phone, reminderFor(f, me, myName, myCliq, reg))} />}
          <IconTile icon={<FileText />} label={s.statementShort} expanded={panel?.kind === "share"} onClick={() => setPanel(panel?.kind === "share" ? null : { kind: "share" })} />
        </div>
      )}
      {showForm && entryForm}

      {panel?.kind === "addPhone" && (
        <form className="confirm calm add-phone" onSubmit={addPhone}>
          <span>{s.addPhoneHint(f.name)}</span>
          <input inputMode="tel" dir="ltr" autoFocus value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="079 123 4567" aria-label={s.phone} />
          <div className="actions">
            <button className="btn paid" disabled={busy || !newPhone.trim()}>{s.addPhoneBtn}</button>
            <button type="button" className="btn ghost" onClick={() => setPanel(null)}>{s.no}</button>
          </div>
        </form>
      )}
      {panel?.kind === "settle" && (
        <div className="confirm calm">
          <span>{s.settleConfirm(f.name, jod(Math.abs(f.balance)), f.balance > 0)}</span>
          <div className="actions"><button className="btn paid" disabled={busy} onClick={settle}>{s.yesSettle}</button><button className="btn ghost" onClick={() => setPanel(null)}>{s.no}</button></div>
        </div>
      )}

      {panel?.kind === "share" && (
        <div className="confirm calm share-pick">
          <span>{s.statementHow(f.name)}</span>
          <div className="actions">
            {!local && <a className="btn wa" href={waLink(phone, statement)} target="_blank" rel="noopener" onClick={() => setPanel(null)}><WhatsApp />{s.statementAsText}</a>}
            <button className="btn ghost" onClick={() => { setPanel(null); if (!openStatement({ txns: f.txns, me, myName, name: f.name, phone, balance: f.balance })) toast(s.popupBlocked); }}><span aria-hidden="true">📄</span> {s.statementPdf}</button>
          </div>
        </div>
      )}

      {f.txns.length > 0 && (() => {
        const open = [...paid.values()].filter((x) => !x.done).length;
        return (
          <div className="section-h entries-h">
            <h3>{s.itemsTitle}</h3>
            <span className="muted">{open ? s.openItems(open) : s.allPaid}</span>
          </div>
        );
      })()}
      <div className="entries">
        {!f.txns.length ? <div className="empty">{s.nothingYet}</div> : f.txns.map((t) => {
          const v = signedFor(t, me);
          const c = chipFor(t, me, s);
          const isVoid = voided.has(t.id);
          const canUndo = !isVoid && t.kind !== "reversal" && t.createdBy === me;
          const ps = !isVoid && isDebtItem(t) ? paid.get(t.id) : undefined;
          return (
            <div key={t.id} className={`entry${isVoid ? " void" : ""}${ps?.done ? " is-paid" : ""}${t.createdBy !== me ? " by-other" : ""}`}>
              <div className="txt">
                <span className={`chip ${c.cls}`}>{c.text}</span>{t.pays ? t.note.replace(/^سداد: /, "") : t.note}
                <div className="meta">
                  {dateLabel(t.createdAt, s)} · {t.createdBy === me ? s.youAdded : (
                    // Added by them: only they can change or cancel it
                    <button type="button" className="by-badge" onClick={() => toast(s.onlyTheyCanEdit(t.createdByName || f.name))}
                      aria-label={`${s.theyAdded(t.createdByName || f.name)}. ${s.onlyTheyCanEdit(t.createdByName || f.name)}`}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
                      {s.theyAdded(t.createdByName || f.name)}
                    </button>
                  )}{isVoid ? ` · ${s.struckTag}` : ""}
                </div>
              </div>
              <div className={`amt num ${v > 0 ? "pos" : "neg"}`}>{jod(t.amount)}<span className="sr-only">{v > 0 ? ` ${s.owedShort}` : ` ${s.oweShort}`}</span></div>
              <div className="entry-actions">
                {(() => {
                  const n = comments.filter((x) => x.txnId === t.id).length;
                  const isOpen = openThread === t.id;
                  return (
                    <button className={`talk${n ? " has" : ""}`} aria-expanded={isOpen} onClick={() => setOpenThread(isOpen ? null : t.id)}>
                      <span aria-hidden="true">💬</span> {n ? s.commentsCount(n) : s.addComment}
                    </button>
                  );
                })()}
                {ps && <PayToggle txn={t} left={ps.left} done={ps.done} phone={phone} name={f.name} history={f.txns} />}
                {canUndo && (
                  <MoreMenu label={s.moreFor(t.note || c.text)}
                    items={[{ label: s.strikeDebt, danger: true, onSelect: () => setPanel({ kind: "undo", txn: t }) }]} />
                )}
              </div>
              {panel?.kind === "undo" && panel.txn.id === t.id && (
                // Shown right under the entry, naming the amount and the person, so a strike is never one tap
                <div className="confirm" role="alertdialog" aria-label={s.strikeDebt}>
                  <span>{s.strikeConfirm(t.note || c.text, jod(t.amount), f.name)}</span>
                  <div className="actions">
                    <button className="btn owe" disabled={busy} onClick={async () => { await undo(t); setPanel((cur) => (cur?.kind === "undo" ? null : cur)); }}>{s.yesStrike}</button>
                    <button className="btn ghost" onClick={() => setPanel(null)}>{s.no}</button>
                  </div>
                </div>
              )}
              {openThread === t.id && <Thread txn={t} />}
            </div>
          );
        })}
      </div>
      <p className="note">{s.colorsNote}</p>
    </Sheet>
  );
}

/** Comments under one entry: both people can write, nobody can edit or delete. */
function Thread({ txn }: { txn: Txn }) {
  const { comments, backend, me, toast } = useApp();
  const { t: s } = useDialect();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = comments.filter((c) => c.txnId === txn.id).sort((a, b) => a.createdAt - b.createdAt);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    setBusy(true);
    try { await backend.addComment(txn, v.slice(0, 300)); setText(""); }
    catch { toast(s.tryAgain); }
    finally { setBusy(false); }
  }

  return (
    <div className="thread">
      {list.map((c) => (
        <div key={c.id} className={`bubble${c.by === me ? " mine" : ""}`}>
          <span className="who">{c.by === me ? s.me : c.byName}</span>
          <span className="text">{c.text}</span>
          <span className="when">{dateLabel(c.createdAt, s)}</span>
        </div>
      ))}
      <form className="say" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={s.commentPh} aria-label={s.commentPh} maxLength={300} autoFocus />
        <button className="btn small" disabled={busy || !text.trim()}>{s.send}</button>
      </form>
    </div>
  );
}
