import { useEffect, useState } from "react";
import { groupActivity, orderStatus } from "@daftarna/core/activity";
import { jod, type Fils } from "@daftarna/core/money";
import { displayPhone, type Phone } from "@daftarna/core/phone";
import type { Group, JoinRequest } from "../data/backend";
import { useApp } from "./AppContext";
import { Avatar } from "./Avatar";
import { Sheet } from "./Sheet";
import { Cart, Plus, WhatsApp } from "./icons";
import { IconTile } from "./IconTile";
import { DeleteToggle } from "./DeleteToggle";
import { groupBalance } from "@daftarna/core/friends";
import { groupAdmin, requestsForGroup } from "@daftarna/core/invite";
import { clearInvite, inviteLink } from "./invite";
import { dateLabel } from "./util";
import { useT, type Strings } from "./i18n";
import { LOCALE } from "@daftarna/core/locale";

/** An amount always with «لك» or «عليك», never the colour alone. */
function mineText(v: Fils, t: Strings): string {
  return v > 0 ? `${t.owedShort} ${jod(v)}` : v < 0 ? `${t.oweShort} ${jod(-v)}` : t.notForMe;
}

export const GROUP_EMOJIS = ["🍕", "💼", "🏠", "☕", "✈️", "⚽", "🎓", "🎉"];

export function NewGroupSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { backend, toast } = useApp();
  const t = useT();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(GROUP_EMOJIS[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setErr(t.groupNameMissing); return; }
    setBusy(true);
    try {
      const g = await backend.createGroup(name.trim(), emoji);
      toast(`${t.groupCreated(g.name)} ${g.emoji}`);
      onCreated(g.id);
    } catch {
      setErr(t.tryAgain);
      setBusy(false);
    }
  }

  return (
    <Sheet title={t.newGroup} onClose={onClose}>
      <form className="stack" onSubmit={create}>
        <div>
          <label className="l" htmlFor="gname">{t.groupName}</label>
          <input id="gname" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t.groupNamePh} maxLength={40} />
        </div>
        <div>
          <span className="l" id="emoji-l">{t.pickIcon}</span>
          <div className="emoji-pick" role="radiogroup" aria-labelledby="emoji-l">
            {GROUP_EMOJIS.map((x) => (
              <button type="button" key={x} role="radio" aria-checked={emoji === x} onClick={() => setEmoji(x)}>{x}</button>
            ))}
          </div>
        </div>
        {err && <p className="err">{err}</p>}
        <button className="btn big block" disabled={busy}>{busy ? t.wait : t.createGroup}</button>
        <p className="note">{t.newGroupNote}</p>
      </form>
    </Sheet>
  );
}

function InviteCard({ group }: { group: Group }) {
  const { toast } = useApp();
  const t = useT();
  const link = inviteLink(group.id);
  const text = t.inviteText(`${group.name} ${group.emoji}`, link);
  const canShare = typeof navigator.share === "function";
  async function share() {
    try { await navigator.share({ title: t.inviteSubject(group.name), text }); } catch { /* cancelled */ }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); toast(t.copied); }
    catch { toast(t.copyFailed); }
  }
  return (
    <div className="invite">
      <b>{t.inviteTitle}</b>
      <span className="muted">{t.inviteHint}</span>
      <div className="invite-link" dir="ltr">{link.replace(/^https?:\/\//, "")}</div>
      <div className="actions">
        {canShare && <button className="btn small" onClick={share}>{t.share}</button>}
        <button className="btn small soft" onClick={copy}>{t.copy}</button>
        <a className="btn small soft" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener"><WhatsApp />{t.whatsapp}</a>
        <a className="btn small soft" href={`mailto:?subject=${encodeURIComponent(t.inviteSubject(group.name))}&body=${encodeURIComponent(text)}`}>{t.email}</a>
      </div>
    </div>
  );
}

/** Someone waiting to be let in. Declining asks once more; approving doesn't, since the admin can remove them later. */
function RequestRow({ r }: { r: JoinRequest }) {
  const { backend, toast } = useApp();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  async function answer(yes: boolean) {
    setBusy(true);
    try {
      if (yes) await backend.approveJoin(r); else await backend.removeJoinRequest(r);
      toast(yes ? t.addedToGroup(r.name) : t.declined(r.name));
    } catch { toast(t.tryAgain); setBusy(false); }
  }
  return (
    <div className="row static join-req">
      <Avatar name={r.name} id={r.phone} />
      <span className="who"><b>{r.name}</b><span dir="ltr" className="join-phone">{displayPhone(r.phone)}</span></span>
      {asking ? (
        <div className="actions">
          <button className="btn small danger" disabled={busy} onClick={() => answer(false)}>{t.yesDecline}</button>
          <button className="btn small soft" disabled={busy} onClick={() => setAsking(false)}>{t.no}</button>
        </div>
      ) : (
        <div className="actions">
          <button className="btn small" disabled={busy} aria-label={t.approveNamed(r.name)} onClick={() => answer(true)}>{t.approve}</button>
          <button className="btn small soft" disabled={busy} aria-label={t.declineNamed(r.name)} onClick={() => setAsking(true)}>{t.decline}</button>
        </div>
      )}
    </div>
  );
}

export function GroupSheet({ id, onClose, onFriend, onAddMember, onOperation, onOrder }: {
  id: string; onClose: () => void; onFriend: (p: Phone) => void; onAddMember: () => void; onOperation: () => void;
  onOrder: (orderId: string) => void;
}) {
  const { groups, friends, me, myName, orders, backend, toast, txns, joinRequests } = useApp();
  const [starting, setStarting] = useState(false);
  async function start(kind?: "outing") {
    setStarting(true);
    try {
      const day = new Date().toLocaleDateString(LOCALE, { weekday: "long" });
      const o = await backend.createOrder(g!, kind ? t.outingTitle(day) : t.orderTitle(day), kind);
      onOrder(o.id);
    } catch { toast(t.tryAgain); setStarting(false); }
  }
  const [invite, setInvite] = useState<boolean | null>(null);
  const [ending, setEnding] = useState<null | "leave" | "delete">(null);
  const [busyEnd, setBusyEnd] = useState(false);
  const t = useT();
  async function endGroup(how: "leave" | "delete") {
    setBusyEnd(true);
    try {
      if (how === "delete") await backend.deleteGroup(id); else await backend.leaveGroup(id);
      toast(how === "delete" ? t.groupDeleted : t.groupLeft);
      onClose();
    } catch { toast(t.tryAgain); setBusyEnd(false); }
  }
  const g = groups.find((x) => x.id === id);
  if (!g) return null;
  const net = groupBalance(g, friends, me);
  const others = g.members.filter((p) => p !== me);
  const alone = others.length === 0;
  // The invite card is open while you're alone in the group, and folds away once people have joined
  const showInvite = invite ?? alone;
  // Open orders wait for their bill; split ones say what they came to (the last three)
  const groupOrders = orders.filter((o) => o.groupId === g.id).sort((a, b) => b.createdAt - a.createdAt);
  const openOrders = groupOrders.filter((o) => o.status === "open");
  const splitOrders = groupOrders.flatMap((o) => {
    const st = orderStatus(o, txns, me);
    return o.status === "done" && st?.state === "split" ? [{ o, st }] : [];
  }).slice(0, 3);
  const activity = groupActivity(txns, g.id, me);
  const requests = requestsForGroup(joinRequests, g, me);

  return (
    <Sheet title={g.name} lead={<span className="g-emoji" aria-hidden="true">{g.emoji}</span>} onClose={onClose} full>
      <div className="muted" style={{ marginTop: -8 }}>{t.people(g.members.length)}</div>

      {net !== 0 && (
        <div className={`net-strip ${net > 0 ? "pos" : "neg"}`}>
          <span>{net > 0 ? t.groupOwesMe : t.iOweGroup}</span>
          <b className="num">{jod(Math.abs(net))}</b>
        </div>
      )}

      {requests.length > 0 && (
        <section aria-labelledby="join-req-h">
          <div className="section-h"><h3 id="join-req-h">{t.joinRequests}</h3></div>
          <div className="list">{requests.map((r) => <RequestRow key={r.id} r={r} />)}</div>
        </section>
      )}

      <div className="section-h">
        <h3>{t.members}</h3>
        <div className="mini-actions">
          <button className="btn small soft" onClick={onAddMember}>{t.addByPhone}</button>
          <button className="btn small soft" aria-expanded={showInvite} onClick={() => setInvite(!showInvite)}><span aria-hidden="true">🔗</span> {t.inviteShort}</button>
        </div>
      </div>
      {showInvite && <InviteCard group={g} />}
      <div className="list">
        <div className="row static">
          <Avatar name={myName} id={me} />
          <span className="who"><b>{t.meNamed(myName)}</b></span>
        </div>
        {others.map((p) => {
          const f = friends.find((x) => x.phone === p);
          // What's open with them inside this group only
          const bal = groupBalance(g, friends, me, p);
          const cls = bal > 0 ? "pos" : bal < 0 ? "neg" : "zero";
          const name = f?.name ?? g.names[p] ?? p;
          return (
            <div key={p} className="row-wrap">
              <button className="row" onClick={() => onFriend(p)}>
                <Avatar name={name} id={p} />
                <span className="who"><b>{name}</b></span>
                <span className={`bal num ${cls}`}>
                  {cls === "zero" ? t.settled : jod(Math.abs(bal))}
                  <small>{cls === "pos" ? t.owedShort : cls === "neg" ? t.oweShort : ""}</small>
                </span>
              </button>
              {g.createdBy === me && (
                <DeleteToggle label={name} onConfirm={async () => {
                  try { await backend.removeGroupMember(g.id, p); toast(t.memberRemoved(name)); } catch { toast(t.tryAgain); }
                }} />
              )}
            </div>
          );
        })}
      </div>

      {(openOrders.length > 0 || splitOrders.length > 0) && (
        <section className="orders">
          <div className="section-h"><h3>{t.orders}</h3></div>
          {openOrders.map((o) => {
            const filled = o.parties.filter((p) => o.lines[p]?.trim()).length;
            const outing = o.kind === "outing";
            return (
              <div key={o.id} className="row-wrap">
              <button className="row" onClick={() => onOrder(o.id)}>
                <span className="g-emoji" aria-hidden="true">{outing ? "🏕️" : "🛒"}</span>
                <span className="who">
                  <b>{o.title}</b>
                  <span className="order-status waiting">{outing ? t.outingWaiting : t.orderWaiting}</span>
                  <span>{(outing ? t.outingFilled : t.orderFilled)(filled, o.parties.length)}</span>
                </span>
              </button>
                <DeleteToggle label={o.title} onConfirm={async () => {
                  try { await backend.closeOrder(o.id); toast(t.orderRemoved); } catch { toast(t.tryAgain); }
                }} />
              </div>
            );
          })}
          {splitOrders.map(({ o, st }) => (
            <div key={o.id} className="row static">
              <span className="g-emoji" aria-hidden="true">{o.kind === "outing" ? "🏕️" : "🛒"}</span>
              <span className="who">
                <b>{o.title}</b>
                <span className="order-status done">{`${t.orderSplit} · ${mineText(st.mine, t)}`}</span>
              </span>
            </div>
          ))}
        </section>
      )}

      <section className="activity" aria-labelledby="activity-h">
        <div className="section-h"><h3 id="activity-h">{t.activityTitle}</h3></div>
        {!activity.length ? <p className="muted">{t.activityEmpty}</p> : (
          <div className="list">
            {activity.map((a) => (
              <div key={a.key} className={`row static${a.struck ? " void" : ""}`}>
                <span className="who">
                  <b>{a.type === "payment" ? `${t.chipPayment}: ${a.note.replace(/^سداد: /, "") || t.debtWord}` : a.note || t.debtWord}</b>
                  <span className="muted">{dateLabel(a.at, t)} · {a.byMe ? t.activityByMe : t.activityBy(a.byName)}{a.struck ? ` · ${t.struckTag}` : ""}</span>
                </span>
                <span className={`bal num ${a.mine > 0 ? "pos" : a.mine < 0 ? "neg" : "zero"}`}>{mineText(a.mine, t)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="group-end">
        {!ending ? (
          <div className="group-end-links">
            {g.createdBy === me || alone
              ? <button className="link-btn danger" onClick={() => setEnding("delete")}><span aria-hidden="true">🗑</span> {t.deleteGroup}</button>
              : null}
            {!alone && <button className="link-btn danger" onClick={() => setEnding("leave")}>↩ {t.leaveGroup}</button>}
          </div>
        ) : (
          <div className="confirm danger-box">
            <span>{ending === "delete" ? t.deleteGroupConfirm(g.name) : t.leaveGroupConfirm(g.name)}</span>
            <div className="actions">
              <button className="btn danger" disabled={busyEnd} onClick={() => endGroup(ending)}>{ending === "delete" ? t.yesDelete : t.yesLeave}</button>
              <button className="btn ghost" onClick={() => setEnding(null)}>{t.no}</button>
            </div>
          </div>
        )}
      </section>

      <div className="sticky-foot group-foot">
        {alone
          ? <button className="btn big warm" disabled><Plus />{t.addSomeoneFirst}</button>
          : (
            <div className="tiles">
              <IconTile primary icon={<Plus />} label={t.addOperation} onClick={onOperation} />
              <IconTile icon={<Cart />} label={t.newOrder} onClick={() => start()} disabled={starting} />
            </div>
          )}
      </div>
    </Sheet>
  );
}

export function JoinSheet({ id, onClose, onJoined }: { id: string; onClose: () => void; onJoined: (id: string) => void }) {
  const { backend, groups, joinRequests, me, toast } = useApp();
  const t = useT();
  const [g, setG] = useState<Group | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const already = groups.some((x) => x.id === id);
  const sent = joinRequests.some((r) => r.groupId === id && r.phone === me);

  useEffect(() => {
    if (already) { clearInvite(); onJoined(id); return; }
    backend.getGroup(id).then(setG);
  }, [backend, id, already, onJoined]);

  const close = () => { clearInvite(); onClose(); };
  const adminName = (x: Group) => x.names[groupAdmin(x)] || t.adminTag;
  async function join() {
    setBusy(true);
    try {
      await backend.requestJoin(id);
      clearInvite();
    } catch { toast(t.tryAgain); }
    setBusy(false);
  }

  return (
    <Sheet title={t.joinTitle} onClose={close}>
      {g === undefined ? (
        <div className="center"><div className="spinner" /></div>
      ) : g === null ? (
        <div className="empty">
          <h3>{t.badLink}</h3>
          <div>{t.badLinkHint}</div>
          <button className="btn" onClick={close}>{t.ok}</button>
        </div>
      ) : (
        <div className="stack center-text">
          <div className="join-emoji" aria-hidden="true">{g.emoji}</div>
          <h3 className="join-name">{g.name}</h3>
          <div className="avatars" aria-label={`${t.members}: ${g.members.map((p) => g.names[p]).join("، ")}`}>
            {g.members.slice(0, 6).map((p) => <Avatar key={p} name={g.names[p] || "؟"} id={p} size={40} />)}
          </div>
          <p className="muted" style={{ margin: 0 }}>{g.members.map((p) => g.names[p]).filter(Boolean).join("، ")}</p>
          {sent ? (
            <>
              <div role="status"><b>{t.joinSentTitle}</b><p className="muted">{t.joinSentLine(adminName(g))}</p></div>
              <button className="btn big block" onClick={close}>{t.ok}</button>
            </>
          ) : (
            <>
              <p className="note">{t.joinNeedsAdmin(adminName(g))}</p>
              <button className="btn big block" disabled={busy} onClick={join}>{busy ? t.wait : t.join}</button>
              <button className="link-btn" onClick={close}>{t.notNow}</button>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
