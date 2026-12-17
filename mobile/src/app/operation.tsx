// "Add an operation", from a group or on its own (from home: any friends, outside every group): a gift, a trip or a shared expense with one payer, split equally
// or by fixed amounts. A restaurant bill goes to the bill flow; a trip where several people paid
// goes to the outing; a plain debt goes to the new-debt form.
import { waTxnMessage } from "@daftarna/core/messages";
import { balanceAfter } from "@daftarna/core/friends";
import { dayStamp } from "@daftarna/core/i18n";
import type { Txn } from "@daftarna/core/ledger";
import { findMemberByName } from "@daftarna/core/match";
import { filsToInput, jod, parseJod, type Fils } from "@daftarna/core/money";
import {
  myImpact, operationNote, operationShares, operationTxns, validateOperation,
  type OperationInput, type OperationKind, type OperationProblem,
} from "@daftarna/core/operation";
import { isLocalId, normalizePhone, type Phone } from "@daftarna/core/phone";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { canPickContact, pickContact, pickContactName } from "@/screens/contactPicker";
import { SendRow } from "@/screens/SendRow";
import { Avatar, Button, Chip, ErrorText, Field, Icon, more, Row, Screen, styles as ui, type IconName } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

type Kind = OperationKind | "bill" | "debt";
type Step = "type" | "details" | "payer" | "recipient" | "people" | "split" | "review" | "done";

const KINDS: { id: Kind; icon: IconName }[] = [
  { id: "bill", icon: "file-text" },
  { id: "gift", icon: "gift" },
  { id: "trip", icon: "map" },
  { id: "shared", icon: "shopping-bag" },
  { id: "debt", icon: "repeat" },
];

const newOpId = () => `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default function Operation() {
  // kind=gift opens a gift straight away. A gift is personal: it is never tied to a group
  const params = useLocalSearchParams<{ groupId?: string; kind?: string }>();
  const { t, groups, friends, me, myName, backend, toast, txns, registered } = useApp();
  const g = params.groupId ? groups.find((x) => x.id === params.groupId) : undefined;
  const startKind = params.kind === "gift" || params.kind === "trip" || params.kind === "shared" ? params.kind : null;
  const [step, setStep] = useState<Step>(startKind ? "details" : "type");
  const [kind, setKind] = useState<OperationKind>(startKind ?? "shared");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [payer, setPayer] = useState<Phone>(me);
  const [recipient, setRecipient] = useState<{ phone?: Phone; name: string } | null>(null);
  const [otherName, setOtherName] = useState("");
  const [people, setPeople] = useState<Phone[]>([]);
  const [method, setMethod] = useState<"equal" | "custom">("equal");
  const [custom, setCustom] = useState<Record<Phone, string>>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Txn[]>([]);
  // One id per submission, so pressing save again after a network error can't record it twice
  const [opId] = useState(newOpId);

  if (params.groupId && !g) return <Screen title={t.addOperation} close onBack={() => router.back()}><Text style={ui.muted}>{t.badLinkHint}</Text></Screen>;

  const members = g ? [me, ...g.members.filter((p) => p !== me)] : [me, ...friends.map((f) => f.phone).filter((p) => p !== me)];
  const nameOf = (p: Phone) => (p === me ? t.meNamed(myName) : friends.find((f) => f.phone === p)?.name ?? g?.names[p] ?? p);
  const shortName = (p: Phone) => (p === me ? t.me : friends.find((f) => f.phone === p)?.name ?? g?.names[p] ?? p);
  const total = parseJod(amount) ?? 0;
  const contributors = members.filter((p) => !(kind === "gift" && recipient?.phone === p));
  // A typed name that belongs to a member ("امل" for أمل) means that member, so they never pay for their own gift
  const typedMember = otherName.trim()
    ? findMemberByName(otherName, members.filter((p) => p !== me).map((p) => ({ id: p, name: shortName(p) })))
    : undefined;

  const op: OperationInput = {
    kind, title, total, payer,
    participants: people.filter((p) => contributors.includes(p)),
    split: method === "equal" ? { method: "equal" } : { method: "custom", amounts: Object.fromEntries(people.map((p) => [p, parseJod(custom[p] ?? "") ?? 0])) },
    ...(kind === "gift" && recipient ? { recipient } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  };
  const problem = validateOperation(op);
  const result = problem ? null : operationShares(op);

  const problemText = (p: OperationProblem): string => {
    switch (p.kind) {
      case "noTitle": return t.opNeedTitle;
      case "badTotal": return t.opNeedTotal;
      case "noParticipants": return t.opNeedPeople;
      case "noRecipient": return t.opNeedRecipient;
      case "recipientContributes": return t.opRecipientNotPayer;
      case "recipientPays": return t.opRecipientPays;
      case "customMismatch": return p.diff > 0 ? t.opCustomLeft(jod(p.diff)) : t.opCustomOver(jod(-p.diff));
      case "badCustom": return t.badPrice;
    }
  };

  function go(next: Step) { setErr(""); setStep(next); }
  /** Someone who isn't a friend yet: picked from the phone's contacts, saved as a friend, and selected. */
  async function addFromContacts() {
    try {
      const c = await pickContact(true);
      if (!c) return;
      const p = c.phones.map((x) => normalizePhone(x)).find((x): x is Phone => !!x);
      if (!p) { setErr(t.contactNoPhone(c.name)); return; }
      if (p === me) { setErr(t.thatsYou); return; }
      if (!friends.some((f) => f.phone === p)) await backend.saveContact({ phone: p, name: c.name.slice(0, 40) });
      setErr("");
      setPeople((ps) => (ps.includes(p) ? ps : [...ps, p]));
    } catch { setErr(t.tryAgain); }
  }
  async function startOuting() {
    try {
      const day = dayStamp(new Date());
      const o = await backend.createOrder(g!, t.outingTitle(day), "outing");
      router.replace({ pathname: "/outing/[id]", params: { id: o.id } });
    } catch { setErr(t.tryAgain); }
  }
  function pickKind(k: Kind) {
    if (k === "bill") { router.replace({ pathname: "/split", params: g ? { groupId: g.id } : {} }); return; }
    if (k === "debt") { router.replace({ pathname: "/debt", params: {} }); return; }
    // From a group, a gift leaves it: who chips in is picked from all friends, and the group never sees it
    if (k === "gift" && g) { router.replace({ pathname: "/operation", params: { kind: "gift" } }); return; }
    setKind(k);
    go("details");
  }
  function detailsNext() {
    if (!title.trim()) { setErr(t.opNeedTitle); return; }
    if (!(total > 0)) { setErr(t.opNeedTotal); return; }
    go("payer");
  }
  function recipientNext() {
    const r = recipient?.phone ? recipient
      : typedMember ? { phone: typedMember, name: shortName(typedMember) }
      : otherName.trim() ? { name: otherName.trim() } : null;
    if (!r) { setErr(t.opNeedRecipient); return; }
    if (r.phone && r.phone === payer) { setErr(t.opRecipientPays); return; }
    setRecipient(r);
    setPeople((ps) => ps.filter((p) => p !== r.phone));
    go("people");
  }
  async function save() {
    if (problem) { setErr(problemText(problem)); return; }
    const r = operationShares(op);
    setBusy(true); setErr("");
    try {
      const out = await backend.addTxns(operationTxns(op, me, myName, g?.id), {
        restaurant: title.trim().slice(0, 60), payer,
        items: [{ id: "op", name: operationNote(op) || title.trim(), qty: 1, price: total }],
        eaters: { op: op.participants },
        extras: { tax: 0, service: 0, delivery: 0, discount: 0 },
        shares: r.shares, total, kind,
        ...(kind === "gift" && recipient ? { recipient: recipient.name.slice(0, 40) } : {}),
      }, opId);
      setMade(out);
      toast(t.opSaved);
      go("done");
    } catch { setErr(t.saveFailed); }
    finally { setBusy(false); }
  }

  const STEPS: Step[] = kind === "gift"
    ? ["details", "payer", "recipient", "people", "split", "review"]
    : ["details", "payer", "people", "split", "review"];
  const idx = STEPS.indexOf(step);
  const back = () => (step === "done" ? router.back() : idx > 0 ? go(STEPS[idx - 1]) : step === "details" && !startKind ? go("type") : router.back());
  const kindLabel: Record<Kind, string> = { bill: t.opBill, gift: t.opGift, trip: t.opTrip, shared: t.opShared, debt: t.opDebt };
  const titles: Record<Step, string> = {
    type: t.addOperation, details: kindLabel[kind], payer: t.opWhoPaid, recipient: t.opForWhom,
    people: t.opWhoShares, split: t.opHowSplit, review: t.opReview, done: t.opDone,
  };
  const next = (label: string, onPress: () => void, disabled = false) => <Button label={label} onPress={onPress} disabled={disabled} />;
  const foot =
    step === "details" ? next(t.next, detailsNext)
    : step === "payer" ? next(t.next, () => go(kind === "gift" ? "recipient" : "people"))
    : step === "recipient" ? next(t.next, recipientNext)
    : step === "people" ? next(t.next, () => (op.participants.length ? go("split") : setErr(t.opNeedPeople)), !op.participants.length)
    : step === "split" ? next(t.opToReview, () => (problem ? setErr(problemText(problem)) : go("review")), !!problem)
    : step === "review" ? <Button label={busy ? t.wait : t.opSave} busy={busy} onPress={() => void save()} />
    : step === "done" ? <Button label={t.seeAccounts} onPress={() => router.back()} />
    : undefined;

  return (
    <Screen title={titles[step]} close={step === "type" || step === "done"} onBack={back} foot={foot}>
      {idx >= 0 && (
        <View style={s.steps} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {STEPS.map((x, i) => <View key={x} style={[s.dot, i <= idx && s.dotOn]} />)}
        </View>
      )}

      {step === "type" && (
        <>
          <Text style={more.note}>{g ? t.opTypeHint(g.name) : t.opTypeHintPersonal}</Text>
          {KINDS.map((k) => (
            <Row key={k.id} label={kindLabel[k.id]} onPress={() => pickKind(k.id)}>
              <View style={more.emojiBox}><Icon name={k.icon} color={colors.primary} /></View>
              <View style={more.grow}>
                <Text style={ui.name}>{kindLabel[k.id]}</Text>
                <Text style={ui.muted}>{t.opTypeDesc[k.id]}</Text>
              </View>
            </Row>
          ))}
        </>
      )}

      {step === "details" && (
        <>
          <Field label={t.opName} value={title} onChangeText={setTitle} placeholder={t.opNamePh[kind]} maxLength={60} autoFocus />
          <Field label={`${t.opTotal} (${t.jod})`} value={amount} onChangeText={setAmount} placeholder="0.000" keyboardType="decimal-pad" ltr />
          <Field label={t.opNote} value={note} onChangeText={setNote} placeholder={t.opNotePh} maxLength={80} />
          <Text style={more.note}>{g ? t.opInGroup(g.emoji, g.name) : t.opPersonal}</Text>
          {kind === "trip" && g && <Button kind="link" label={t.opManyPaid} onPress={() => void startOuting()} />}
        </>
      )}

      {step === "payer" && (
        <>
          <Text style={more.note}>{t.opPayerHint}</Text>
          <View style={more.wrap}>{members.map((p) => <Chip key={p} label={shortName(p)} selected={payer === p} onPress={() => setPayer(p)} />)}</View>
        </>
      )}

      {step === "recipient" && (
        <>
          <Text style={more.note}>{t.opRecipientHint}</Text>
          <View style={more.wrap}>
            {members.filter((p) => p !== me && p !== payer).map((p) => (
              <Chip key={p} label={shortName(p)} selected={recipient?.phone === p}
                onPress={() => { setRecipient({ phone: p, name: shortName(p) }); setOtherName(""); }} />
            ))}
          </View>
          <Field label={t.opRecipientOther} value={otherName} maxLength={40} placeholder={t.opRecipientOtherPh}
            onChangeText={(v) => { setOtherName(v); if (v.trim()) setRecipient(null); }} />
          {canPickContact() && (
            <Button kind="link" label={t.opFromContacts} onPress={() => {
              pickContactName().then((n) => { if (n) { setOtherName(n.slice(0, 40)); setRecipient(null); setErr(""); } }, () => {});
            }} />
          )}
          {typedMember && (
            <Button kind="link" label={t.opRecipientIsMember(shortName(typedMember))}
              onPress={() => { setRecipient({ phone: typedMember, name: shortName(typedMember) }); setOtherName(""); }} />
          )}
        </>
      )}

      {step === "people" && (
        <>
          <Text style={more.note}>{kind === "gift" ? t.opPeopleGiftHint(recipient?.name ?? "") : t.opPeopleHint}</Text>
          <View style={more.footRow}>
            <Chip label={t.selectAll} onPress={() => setPeople(contributors)} />
            {people.length > 0 && <Chip label={t.clearSelection} onPress={() => setPeople([])} />}
          </View>
          <View style={more.wrap}>
            {contributors.map((p) => (
              <Chip key={p} label={shortName(p)} selected={people.includes(p)}
                onPress={() => setPeople((ps) => (ps.includes(p) ? ps.filter((x) => x !== p) : [...ps, p]))} />
            ))}
          </View>
          {!g && canPickContact() && <Button kind="link" label={t.opAddFromContacts} onPress={() => void addFromContacts()} />}
          <Text style={more.note}>
            {op.participants.length ? t.opSelectedCount(op.participants.length) : t.opNoneSelected}
            {!op.participants.includes(payer) && op.participants.length > 0 ? ` · ${t.opPayerNotSharing(shortName(payer))}` : ""}
          </Text>
        </>
      )}

      {step === "split" && (
        <>
          <View style={more.footRow}>
            <View style={more.grow}><Chip label={t.opEqual} selected={method === "equal"} onPress={() => setMethod("equal")} /></View>
            <View style={more.grow}>
              <Chip label={t.opCustom} selected={method === "custom"} onPress={() => {
                // Start from the equal split, so only the differences need typing
                if (method !== "custom") {
                  const eq = operationShares({ ...op, split: { method: "equal" } }).shares;
                  setCustom(Object.fromEntries(op.participants.map((p) => [p, filsToInput(eq[p] ?? 0)])));
                }
                setMethod("custom");
              }} />
            </View>
          </View>
          <Text style={more.note}>{method === "equal" ? t.opEqualHint : t.opCustomHint}</Text>
          {op.participants.map((p) => (
            <Row key={p}>
              <Avatar name={p === me ? myName : nameOf(p)} id={p} size={36} />
              <View style={more.grow}><Text style={ui.name} numberOfLines={1}>{nameOf(p)}</Text></View>
              {method === "equal"
                ? <Text style={more.amt}>{result ? jod(result.shares[p] ?? 0) : "—"}</Text>
                : <TextInput value={custom[p] ?? ""} onChangeText={(v) => setCustom({ ...custom, [p]: v })} keyboardType="decimal-pad"
                    placeholder="0.000" placeholderTextColor={colors.textSecondary} accessibilityLabel={t.shareOf(shortName(p))}
                    style={[ui.input, s.share]} />}
            </Row>
          ))}
          <View style={[more.sum, more.sumTotal]}><Text style={ui.name}>{t.opTotal}</Text><Text style={more.amt}>{jod(total)}</Text></View>
          {method === "custom" && problem?.kind === "customMismatch" && <Text style={more.warn}>{problemText(problem)}</Text>}
          {method === "equal" && result && result.roundingFils > 0 && (
            <Text style={more.note}>{t.opRounding(result.roundingFils, result.roundedUp.map(shortName).join("، "))}</Text>
          )}
        </>
      )}

      {step === "review" && result && (
        <>
          <View style={more.big}>
            <Text style={more.bigLbl}>{operationNote(op) || title}</Text>
            <Text style={more.bigAmt}>{jod(total)}</Text>
            <Text style={more.bigLbl}>{payer === me ? t.opPaidByMe : t.opPaidBy(shortName(payer))}</Text>
          </View>
          {op.participants.map((p) => (
            <Row key={p}>
              <Avatar name={p === me ? myName : nameOf(p)} id={p} size={36} />
              <View style={more.grow}>
                <Text style={ui.name} numberOfLines={1}>{nameOf(p)}</Text>
                <Text style={ui.muted}>{p === payer ? t.opPayerShare : payer === me ? t.opOwesToMe : t.opOwesTo(shortName(payer))}</Text>
              </View>
              <Text style={more.amt}>{jod(result.shares[p] ?? 0)}</Text>
            </Row>
          ))}
          {kind === "gift" && recipient && <Text style={ui.muted}>{t.opGiftFor(recipient.name)}</Text>}
          {note.trim() ? <Text style={ui.muted}>{`${t.opNote}: ${note.trim()}`}</Text> : null}
          {result.roundingFils > 0 && <Text style={more.note}>{t.opRounding(result.roundingFils, result.roundedUp.map(shortName).join("، "))}</Text>}
          <Impact value={myImpact(op, me)} />
        </>
      )}

      {step === "done" && (
        <>
          <View style={more.big}>
            <Text style={more.bigLbl}>{t.opSaved}</Text>
            <Text style={more.bigAmt}>{jod(total)}</Text>
          </View>
          {payer === me && made.length > 0 && (
            <>
              <Text style={ui.muted}>{t.opTellThem}</Text>
              {made.filter((tx) => !isLocalId(tx.debtor)).map((tx) => (
                <SendRow key={tx.id} phone={tx.debtor} name={nameOf(tx.debtor)} sub={jod(tx.amount)}
                  message={waTxnMessage(tx, me, shortName(tx.debtor), balanceAfter([...txns.filter((x) => x.parties.includes(tx.debtor) && x.id !== tx.id), tx], me), "jo", registered(tx.debtor) === true ? {} : { fromName: myName })} />
              ))}
            </>
          )}
        </>
      )}

      <ErrorText>{err}</ErrorText>
    </Screen>
  );
}

function Impact({ value }: { value: Fils }) {
  const { t } = useApp();
  if (value === 0) return <Text style={more.note}>{t.opImpactNone}</Text>;
  return (
    <View style={[s.impact, { backgroundColor: value > 0 ? colors.owedToMeBg : colors.iOweBg }]}>
      <Text style={value > 0 ? more.pos : more.neg}>{value > 0 ? t.opImpactGet(jod(value)) : t.opImpactOwe(jod(-value))}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  steps: { flexDirection: "row", gap: 6 },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.primary },
  share: { width: 110, minHeight: 44, fontSize: 16, writingDirection: "ltr", textAlign: startAlign },
  impact: { padding: 14, borderRadius: 14 },
});
