import { useCallback, useState } from "react";
import { jod } from "@daftarna/core/money";
import type { Phone } from "@daftarna/core/phone";
import { seedDemo } from "../data/demoBackend";
import { useApp } from "./AppContext";
import { Contacts, Gear, Logo, People, Plus, Scale } from "./icons";
import { AccountsTab, FriendsTab, NewDebtSheet } from "./Tabs";
import type { ManualAction } from "@daftarna/core/ledger";
import { FriendSheet } from "./FriendSheet";
import { AddFriendSheet } from "./AddFriendSheet";
import { SplitFlow } from "./SplitFlow";
import { SettingsSheet } from "./SettingsSheet";
import { GroupSheet, JoinSheet, NewGroupSheet } from "./GroupSheets";
import { OrderSheet } from "./OrderSheet";
import { OutingSheet } from "./OutingSheet";
import { OperationSheet } from "./OperationSheet";
import { EmptyState } from "./EmptyState";
import { groupBalance } from "@daftarna/core/friends";
import { myJoinRequests, requestsForGroup } from "@daftarna/core/invite";
import { DeleteToggle } from "./DeleteToggle";
import { pendingJoin } from "./invite";
import { useT } from "./i18n";
import { LOCALE } from "@daftarna/core/locale";

type Open =
  | { kind: "friend"; phone: Phone; back?: Open; action?: ManualAction }
  | { kind: "quickDebt"; action?: ManualAction; back?: Open }
  | { kind: "add"; groupId?: string; back?: Open; action?: ManualAction }
  | { kind: "split"; groupId?: string; orderId?: string; back?: Open }
  | { kind: "order"; id: string; back?: Open }
  | { kind: "operation"; groupId: string; back?: Open }
  | { kind: "settings" }
  | { kind: "group"; id: string }
  | { kind: "newGroup" }
  | { kind: "join"; id: string }
  | null;

type Tab = "groups" | "friends" | "accounts";

export function Home() {
  const { friends, me, myName, backend, groups, orders, joinRequests, toast } = useApp();
  const t = useT();
  const [open, setOpen] = useState<Open>(() => {
    const j = pendingJoin();
    return j ? { kind: "join", id: j } : null;
  });
  // Always open on the summary: first thing you want to know is how much you're owed and owe
  const [tab, setTabState] = useState<Tab>("accounts");
  const setTab = (x: Tab) => { setTabState(x); window.scrollTo(0, 0); };
  const [accPart, setAccPart] = useState<"in" | "out" | null>("in");

  const close = () => setOpen(null);
  // Closing a sheet opened from a group goes back to that group
  const back = () => setOpen((o) => (o && "back" in o && o.back) || null);
  const openGroup = useCallback((id: string) => setOpen({ kind: "group", id }), []);
  const openFriend = (p: Phone) => setOpen({ kind: "friend", phone: p });
  const waiting = myJoinRequests(joinRequests, groups, me);
  const toDecide = groups.reduce((n, g) => n + requestsForGroup(joinRequests, g, me).length, 0);
  const empty = !groups.length && !friends.length;

  return (
    <>
      <main className="wrap" inert={!!open} aria-hidden={open ? true : undefined}>
        <div className="topbar">
          <div className="brand">
            <span className="logo"><Logo /></span>
            <div>
              <h1>{t.appName}</h1>
              <div className="sub">{tab === "groups" ? t.hi(myName) : tab === "friends" ? t.tabFriends : t.tabAccounts}</div>
            </div>
          </div>
          <button className="icon-btn" onClick={() => setOpen({ kind: "settings" })} aria-label={t.settings}>
            <Gear />
          </button>
        </div>

        {backend.mode === "demo" && (
          <div className="banner">
            <span style={{ flex: 1 }}>{t.demoBanner}</span>
            {empty && <button className="btn small" onClick={() => seedDemo(me, myName)}>{t.fillDemo}</button>}
          </div>
        )}

        {friends.length === 0 && groups.length === 0 && tab !== "friends" && (
          <section className="welcome" aria-label={t.firstRunTitle}>
            <h2>{t.firstRunTitle}</h2>
            <p className="muted">{t.welcomeSub}</p>
            <ol>
              <li><span className="n">1</span><span className="what"><b>{t.welcomeS1}</b><small>{t.welcomeS1Hint}</small></span>
                <button className="btn small" onClick={() => setOpen({ kind: "add" })}>{t.welcomeS1Btn}</button></li>
              <li className="later"><span className="n">2</span><span className="what"><b>{t.welcomeS2}</b><small>{t.welcomeS2Hint}</small></span></li>
              <li><span className="n">3</span><span className="what"><b>{t.welcomeS3}</b><small>{t.welcomeS3Hint}</small></span>
                <button className="btn small soft" onClick={() => setOpen({ kind: "newGroup" })}>{t.welcomeS3Btn}</button></li>
            </ol>
          </section>
        )}

        {tab === "groups" ? (
          <section aria-label={t.tabGroups}>
            <div className="groups">
              {groups.length === 0 && friends.length > 0 && waiting.length === 0 && (
                <EmptyState art="group" title={t.noGroupsTitle} line={t.noGroupsLine} />
              )}
              {groups.map((g) => {
                const b = groupBalance(g, friends, me);
                const asks = requestsForGroup(joinRequests, g, me).length;
                return (
                  <button key={g.id} className="gtile" onClick={() => openGroup(g.id)}>
                    <span className="g-emoji" aria-hidden="true">{g.emoji}</span>
                    <span className="g-who">
                      <b>{g.name}</b>
                      <span className="muted">{t.people(g.members.length)}</span>
                      {asks > 0 && <span className="join-asks">{t.joinRequestsN(asks)}</span>}
                    </span>
                    {b !== 0
                      ? <span className={`gbal num ${b > 0 ? "pos" : "neg"}`}>{`${b > 0 ? t.owedShort : t.oweShort} ${jod(Math.abs(b))}`}</span>
                      : <span className="gbal muted">{t.groupEven}</span>}
                    <span className="g-chev" aria-hidden="true">‹</span>
                  </button>
                );
              })}
              {waiting.map((r) => (
                <div key={r.id} className="gtile waiting">
                  <span className="g-emoji" aria-hidden="true">{r.groupEmoji}</span>
                  <span className="g-who"><b>{r.groupName}</b><span className="muted">{t.joinWaiting}</span></span>
                  <DeleteToggle label={`${t.joinCancel}: ${r.groupName}`} onConfirm={async () => {
                    try { await backend.removeJoinRequest(r); toast(t.joinCancelled); } catch { toast(t.tryAgain); }
                  }} />
                </div>
              ))}
              <button className="gtile new" onClick={() => setOpen({ kind: "newGroup" })}>
                <span className="g-emoji" aria-hidden="true"><Plus /></span>
                <span className="g-who">
                  <b>{t.newGroup}</b>
                  <span className="muted">{t.newGroupHint}</span>
                </span>
              </button>
            </div>
          </section>
        ) : tab === "friends" ? (
          <FriendsTab friends={friends} onFriend={openFriend} onAdd={() => setOpen({ kind: "add" })} />
        ) : (
          <AccountsTab friends={friends} onFriend={openFriend} part={accPart} setPart={setAccPart}
            // A new debt from the summary: after picking the person, straight to the amount
            onDebtWith={(p) => setOpen({ kind: "friend", phone: p, action: "iLentHim" })}
            onAdd={() => setOpen({ kind: "add", action: "iLentHim" })} />
        )}
      </main>

      <nav className="tabbar" inert={!!open} aria-hidden={open ? true : undefined} aria-label={t.appName}>
        <button aria-current={tab === "groups" ? "page" : undefined} onClick={() => setTab("groups")}>
          <People />{t.tabGroups}
          {toDecide > 0 && <span className="tab-dot" role="img" aria-label={t.joinRequestsN(toDecide)} />}
        </button>
        <button aria-current={tab === "accounts" ? "page" : undefined} onClick={() => setTab("accounts")}>
          <Scale />{t.tabAccounts}
        </button>
        <button aria-current={tab === "friends" ? "page" : undefined} onClick={() => setTab("friends")}>
          <Contacts />{t.tabFriends}
        </button>
      </nav>

      {open?.kind === "friend" && <FriendSheet key={open.phone} phone={open.phone} startAction={open.action} onClose={back} onOpenFriend={(p) => setOpen({ kind: "friend", phone: p })} />}
      {open?.kind === "quickDebt" && (
        // "+": pick the person first, then a small amount form opens (side preset, changeable there)
        <NewDebtSheet friends={friends} title={open.action === "iLentHim" ? t.iLentWho : open.action === "hePaidMe" ? t.hePaidWho : t.withWho} onClose={back}
          onPick={(p) => setOpen({ kind: "friend", phone: p, action: open.action ?? "iLentHim" })}
          onAdd={() => setOpen({ kind: "add", action: open.action ?? "iLentHim" })} />
      )}

      {!open && (
        <button className="fab" aria-label={t.quickDebtTitle} onClick={() => setOpen({ kind: "quickDebt" })}>
          <Plus />
        </button>
      )}
      {open?.kind === "add" && (
        <AddFriendSheet groupId={open.groupId} onClose={back}
          onAdded={(p) => setOpen(open.groupId ? { kind: "group", id: open.groupId } : { kind: "friend", phone: p, action: open.action })} />
      )}
      {open?.kind === "split" && (
        <SplitFlow groupId={open.groupId} orderId={open.orderId} onClose={back}
          // After a bill, go straight to "settle my accounts" with the right list open
          onDone={(iPaid) => { setOpen(null); setAccPart(iPaid ? "in" : "out"); setTab("accounts"); }} />
      )}
      {open?.kind === "settings" && <SettingsSheet onClose={close} />}
      {open?.kind === "newGroup" && <NewGroupSheet onClose={close} onCreated={openGroup} />}
      {open?.kind === "join" && <JoinSheet id={open.id} onClose={close} onJoined={openGroup} />}
      {open?.kind === "group" && (
        <GroupSheet id={open.id} onClose={close}
          onFriend={(p) => setOpen({ kind: "friend", phone: p, back: open })}
          onAddMember={() => setOpen({ kind: "add", groupId: open.id, back: open })}
          onOperation={() => setOpen({ kind: "operation", groupId: open.id, back: open })}
          onOrder={(oid) => setOpen({ kind: "order", id: oid, back: open })} />
      )}
      {open?.kind === "operation" && (
        <OperationSheet groupId={open.groupId} onClose={back}
          onDebt={() => setOpen({ kind: "quickDebt", back: open })}
          onBill={() => setOpen({ kind: "split", groupId: open.groupId, back: open.back })}
          onOuting={async () => {
            const g = groups.find((x) => x.id === open.groupId);
            if (!g) return;
            try {
              const o = await backend.createOrder(g, t.outingTitle(new Date().toLocaleDateString(LOCALE, { weekday: "long" })), "outing");
              setOpen({ kind: "order", id: o.id, back: open.back });
            } catch { toast(t.tryAgain); }
          }}
          onDone={() => { setOpen(null); setTab("accounts"); }} />
      )}
      {open?.kind === "order" && orders.find((o) => o.id === open.id)?.kind === "outing" && <OutingSheet id={open.id} onClose={back} />}
      {open?.kind === "order" && orders.find((o) => o.id === open.id)?.kind !== "outing" && (
        <OrderSheet id={open.id} onClose={back}
          onBill={() => setOpen({ kind: "split", orderId: open.id, back: open })} />
      )}
    </>
  );
}
