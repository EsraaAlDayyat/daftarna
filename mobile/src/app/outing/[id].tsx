// An outing: next to each member, what they paid. Then "calculate": pick who came, the total is
// split equally among them, and everyone settles with the person who pressed it.
import type { NewTxn } from "@daftarna/core/ledger";
import { waOutingMessage } from "@daftarna/core/messages";
import { jod, type Fils } from "@daftarna/core/money";
import { computeOuting, lineHasParts, NOT_COMING, paidFromLine, type OutingResult } from "@daftarna/core/outing";
import { isLocalId, type Phone } from "@daftarna/core/phone";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { SendRow } from "@/screens/SendRow";
import { Avatar, Button, Field, Icon, more, Row, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

type Step = "fill" | "calc" | "done";

export default function OutingPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, orders, groups, friends, me, myName, backend, toast } = useApp();
  const o = orders.find((x) => x.id === id);
  const g = groups.find((x) => x.id === o?.groupId);
  const [step, setStep] = useState<Step>("fill");
  const [came, setCame] = useState<Phone[] | null>(null);
  const [busy, setBusy] = useState(false);
  // Frozen once saved, so the last step doesn't change if someone edits afterwards
  const [saved, setSaved] = useState<{ r: OutingResult; title: string } | null>(null);

  if (!o && !saved) return <Screen title={t.newOuting} onBack={() => router.back()}><Text style={ui.muted}>{t.badLinkHint}</Text></Screen>;

  const people = o ? [me, ...o.parties.filter((p) => p !== me)].filter((p) => o.parties.includes(p)) : [];
  const paid: Record<Phone, Fils> = {};
  for (const p of people) paid[p] = paidFromLine(o?.lines[p]) ?? 0;
  const defaultCame = o ? people.filter((p) => paidFromLine(o.lines[p]) !== null) : [];
  const attendees = came ?? defaultCame;
  const result = computeOuting(paid, attendees, me);
  const nameOf = (p: Phone) => (p === me ? t.meNamed(myName) : friends.find((f) => f.phone === p)?.name ?? g?.names[p] ?? p);
  const shortName = (p: Phone) => (p === me ? myName : friends.find((f) => f.phone === p)?.name ?? g?.names[p] ?? p);

  async function confirm() {
    if (!o) return;
    const news: NewTxn[] = result.transfers.map((x) => ({
      creditor: x.creditor, debtor: x.debtor, amount: x.amount, kind: "paidFor", note: `طلعة: ${o.title}`.slice(0, 120),
      createdBy: me, createdByName: myName, groupId: o.groupId,
    }));
    setBusy(true);
    try {
      // The entries take the outing's id, so the group page shows it as split
      if (news.length) await backend.addTxns(news, undefined, o.id);
      backend.closeOrder(o.id).catch(() => { /* stays open; harmless */ });
      setSaved({ r: result, title: o.title });
      setStep("done");
      toast(t.outingSaved);
    } catch { toast(t.tryAgain); }
    finally { setBusy(false); }
  }

  if (step === "done" && saved) {
    const { r, title } = saved;
    return (
      <Screen title={title} onBack={() => router.back()} foot={<Button label={t.seeAccounts} onPress={() => router.back()} />}>
        <View style={more.big}>
          <Text style={more.bigLbl}>{t.outingShare(jod(r.share), r.people.length)}</Text>
          <Text style={more.bigAmt}>{jod(r.total)}</Text>
        </View>
        <Text style={ui.muted}>{t.outingDoneNote}</Text>
        {r.people.filter((x) => x.phone !== me && !isLocalId(x.phone)).map((x) => (
          <SendRow key={x.phone} phone={x.phone} name={nameOf(x.phone)}
            sub={x.net === 0 ? t.evenAmt : x.net < 0 ? t.owesYouAmt(jod(-x.net)) : t.youPayAmt(jod(x.net))}
            message={waOutingMessage(shortName(x.phone), title, r.total, x.share, x.paid, x.net)} />
        ))}
      </Screen>
    );
  }

  if (!o) return null;

  if (step === "calc") {
    const mine = result.people.find((x) => x.phone === me);
    return (
      <Screen title={t.calcOuting} onBack={() => setStep("fill")}
        foot={<Button label={attendees.length < 2 ? t.outingNeedsTwo : t.confirmOuting} busy={busy} disabled={attendees.length < 2} onPress={() => void confirm()} />}>
        <View style={more.big}>
          <Text style={more.bigLbl}>{t.outingTotal}</Text>
          <Text style={more.bigAmt}>{jod(result.total)}</Text>
          <Text style={more.bigLbl}>{t.outingShare(jod(result.share), attendees.length)}</Text>
        </View>
        {mine && (
          <View style={[s.mine, { backgroundColor: mine.net > 0 ? colors.owedToMeBg : mine.net < 0 ? colors.iOweBg : colors.card }]}>
            <View style={more.between}>
              <Text style={ui.muted}>{`${t.yourShare}: ${jod(mine.share)}`}</Text>
              <Text style={ui.muted}>{`${t.youPaid}: ${jod(mine.paid)}`}</Text>
            </View>
            <Text style={ui.name}>{mine.net === 0 ? t.youreEven : mine.net > 0 ? t.youGetBack(jod(mine.net)) : t.youStillOwe(jod(-mine.net))}</Text>
          </View>
        )}
        <Text style={ui.h2}>{t.outingWho}</Text>
        <Text style={more.note}>{t.outingWhoHint}</Text>
        {people.map((p) => {
          const on = attendees.includes(p);
          const tr = result.transfers.find((y) => y.creditor === p || y.debtor === p);
          const rel = p === me || !on || !tr ? null : tr.debtor === p ? t.owesYouAmt(jod(tr.amount)) : t.youPayAmt(jod(tr.amount));
          return (
            <Pressable key={p} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={nameOf(p)}
              onPress={() => setCame(on ? attendees.filter((y) => y !== p) : [...attendees, p])}>
              <Row style={!on && { opacity: 0.55 }}>
                <View style={[s.box, on && s.boxOn]}>{on && <Icon name="check" size={16} color="#FFFFFF" />}</View>
                <Avatar name={nameOf(p)} id={p} size={36} />
                <View style={more.grow}>
                  <Text style={ui.name} numberOfLines={1}>{nameOf(p)}</Text>
                  <Text style={ui.muted}>{on ? t.paidLabel(jod(paid[p] ?? 0)) : t.notComing}</Text>
                </View>
                {on && p !== me && <Text style={rel ? (tr!.debtor === p ? more.pos : more.neg) : more.zero}>{rel ?? t.evenAmt}</Text>}
              </Row>
            </Pressable>
          );
        })}
        <Text style={more.note}>{t.outingHubNote}</Text>
      </Screen>
    );
  }

  const closed = o.status === "done";
  return (
    <Screen title={o.title} onBack={() => router.back()}
      foot={<Button icon="divide" label={closed ? t.outingClosed : defaultCame.length < 2 ? t.outingNeedsTwo : t.calcOuting}
        disabled={closed || defaultCame.length < 2} onPress={() => { setCame(null); setStep("calc"); }} />}>
      <Text style={more.note}>{t.outingHint}</Text>
      <OutingName orderId={o.id} value={o.title} />
      {people.map((p) => <PaidLine key={p} orderId={o.id} phone={p} name={nameOf(p)} value={o.lines[p] ?? ""} />)}
    </Screen>
  );
}

/** One person's amount. Saves when the field loses focus, like the order lines. */
function PaidLine({ orderId, phone, name, value }: { orderId: string; phone: Phone; name: string; value: string }) {
  const { t, backend, toast } = useApp();
  const out = value.trim() === NOT_COMING;
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (out ? "" : value);

  async function put(v: string) {
    if (v === value.trim()) return;
    try { await backend.setOrderLine(orderId, phone, v); } catch { toast(t.tryAgain); }
  }
  async function save() {
    if (draft === null) return;
    const v = draft.trim().slice(0, 60);
    setDraft(null);
    if (v && paidFromLine(v) === null) { toast(t.badAmount); return; }
    await put(v);
  }
  const sum = !out && lineHasParts(text) ? paidFromLine(text) : null;

  return (
    <Row style={[{ alignItems: "flex-start" }, out && { opacity: 0.6 }]}>
      <Avatar name={name} id={phone} size={40} />
      <View style={more.grow}>
        <Text style={ui.name}>{name}</Text>
        {out ? <Text style={ui.muted}>{t.notComing}</Text> : (
          <TextInput value={text} onChangeText={setDraft} onBlur={() => void save()} onSubmitEditing={() => void save()}
            placeholder={t.outingPh} placeholderTextColor={colors.textSecondary} maxLength={60} accessibilityLabel={t.outingOf(name)}
            style={[ui.input, s.amount]} />
        )}
        {sum !== null && <Text style={ui.muted}>{t.lineSum(jod(sum))}</Text>}
      </View>
      <Pressable accessibilityRole="button" onPress={() => void put(out ? "" : NOT_COMING)} style={s.chip}>
        <Text style={s.chipText}>{out ? t.coming : t.notComing}</Text>
      </Pressable>
    </Row>
  );
}

/** The outing's name, editable by anyone in it. Saves when the field loses focus. */
function OutingName({ orderId, value }: { orderId: string; value: string }) {
  const { t, backend, toast } = useApp();
  const [draft, setDraft] = useState<string | null>(null);
  async function save() {
    if (draft === null) return;
    const v = draft.trim().slice(0, 60);
    setDraft(null);
    if (!v || v === value) return;
    try { await backend.renameOrder(orderId, v); } catch { toast(t.tryAgain); }
  }
  return (
    <Field label={t.outingName} value={draft ?? value} onChangeText={setDraft} onBlur={() => void save()}
      placeholder={t.outingNamePh} maxLength={60} />
  );
}

const s = StyleSheet.create({
  mine: { padding: 14, borderRadius: 16, gap: 6, borderWidth: 1, borderColor: colors.border },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  amount: { fontSize: 16, minHeight: 46, textAlign: startAlign },
  chip: { minHeight: 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, justifyContent: "center" },
  chipText: { fontSize: 13, fontWeight: "700", color: colors.textSecondary },
});
