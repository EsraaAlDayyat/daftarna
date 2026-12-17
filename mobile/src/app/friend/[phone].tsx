// One friend (docs/screens/Person.png): the balance, quick actions, and each debt with a clear "تم الدفع".
import { isDebtItem, paidStates, paymentFor, reversalOf, reversedIds, settlementFor, signedFor, type Txn } from "@daftarna/core/ledger";
import { reminderFor } from "@daftarna/core/messages";
import { jod } from "@daftarna/core/money";
import { displayPhone, isLocalId, ltrIsolate, waLink } from "@daftarna/core/phone";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ago } from "@/screens/format";
import { Avatar, Button, Icon, IconButton, styles as ui, type IconName } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export default function FriendScreen() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { t, me, myName, myCliq, friends, backend, registered, toast } = useApp();
  const f = friends.find((x) => x.phone === phone);
  const [busy, setBusy] = useState<string | null>(null);
  const voided = useMemo(() => reversedIds(f?.txns ?? []), [f?.txns]);
  const paid = useMemo(() => paidStates(f?.txns ?? []), [f?.txns]);

  if (!f) {
    return (
      <SafeAreaView style={s.screen}>
        <View style={s.head}><IconButton name="chevron-right" label={t.back} onPress={() => router.back()} /></View>
        <Text style={[ui.muted, s.pad]}>{t.nothingYet}</Text>
      </SafeAreaView>
    );
  }

  const local = isLocalId(f.phone);
  const reg = registered(f.phone);
  const openCount = [...paid.values()].filter((x) => !x.done).length;
  const tone = f.balance > 0 ? colors.owedToMe : f.balance < 0 ? colors.iOwe : colors.textSecondary;
  // Newest first, like a statement read from the top
  const list = [...f.txns].sort((a, b) => b.createdAt - a.createdAt);

  async function save(key: string, run: () => Promise<unknown>, done: string) {
    setBusy(key);
    try { await run(); toast(done); } catch { toast(t.saveFailed); } finally { setBusy(null); }
  }

  function markPaid(x: Txn, left: number) {
    void save(x.id, () => backend.addTxns([paymentFor(x, left, me, myName)]), t.markedPaid);
  }

  function settle() {
    const st = settlementFor(f!.balance, me, f!.phone, myName);
    if (!st) return;
    Alert.alert(t.settleUp, t.settleConfirm(f!.name, jod(Math.abs(f!.balance)), f!.balance > 0), [
      { text: t.no, style: "cancel" },
      { text: t.yesSettle, onPress: () => void save("settle", () => backend.addTxns([st]), t.nowSettled) },
    ]);
  }

  // Striking out is in a menu and always asks first, naming the amount and the person
  function more(x: Txn, label: string) {
    Alert.alert(label, undefined, [
      { text: t.no, style: "cancel" },
      {
        text: t.strikeDebt, style: "destructive",
        onPress: () => Alert.alert(t.strikeDebt, t.strikeConfirm(label, jod(x.amount), f!.name), [
          { text: t.no, style: "cancel" },
          { text: t.yesStrike, style: "destructive", onPress: () => void save(x.id, () => backend.addTxns([reversalOf(x, me, myName)]), t.struck) },
        ]),
      },
    ]);
  }

  async function remind() {
    try { await Linking.openURL(waLink(f!.phone, reminderFor(f!, me, myName, myCliq, registered(f!.phone)))); }
    catch { toast(t.openApp); }
  }

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.head}>
          <IconButton name="chevron-right" label={t.back} onPress={() => router.back()} />
          <Avatar name={f.name} id={f.phone} size={48} />
          <View style={s.grow}>
            <Text style={ui.h2} numberOfLines={1}>{f.name}</Text>
            <Text style={ui.muted} numberOfLines={1}>
              {local ? t.nameOnly : `${ltrIsolate(displayPhone(f.phone))}${reg ? ` · ${t.hasApp(f.name)}` : reg === false ? ` · ${t.noApp(f.name)}` : ""}`}
            </Text>
          </View>
        </View>

        <View style={s.balance} accessible>
          <Text style={ui.muted}>{f.balance > 0 ? t.owesMe(f.name) : f.balance < 0 ? t.iOweThem(f.name) : t.evenTag}</Text>
          {f.balance !== 0 && <Text style={[s.bigAmt, { color: tone }]}>{jod(Math.abs(f.balance))}</Text>}
          {f.txns.length > 0 && <Text style={ui.muted}>{openCount ? t.openItems(openCount) : t.allPaid}</Text>}
        </View>

        <View style={s.tiles}>
          <Tile primary icon="plus" label={t.newDebtBtn}
            onPress={() => router.push({ pathname: "/debt", params: { phone: f.phone, side: f.balance < 0 ? "out" : "in" } })} />
          {f.balance > 0 && !local && <Tile icon="bell" label={t.remind} onPress={remind} />}
          {f.balance !== 0 && <Tile icon="check-circle" label={t.settleShort} onPress={settle} busy={busy === "settle"} />}
        </View>

        <View style={s.listHead}>
          <Text style={ui.h2}>{t.itemsTitle}</Text>
          <Text style={ui.muted}>{t.colorsNote}</Text>
        </View>

        {!list.length && <Text style={ui.muted}>{t.nothingYet}</Text>}
        {list.map((x) => {
          const mine = signedFor(x, me) > 0;
          const isVoid = voided.has(x.id);
          const ps = !isVoid && isDebtItem(x) ? paid.get(x.id) : undefined;
          const label = x.pays ? x.note.replace(/^سداد: /, "") : x.note || t.debtWord;
          const byMe = x.createdBy === me;
          const by = x.createdByName || f.name;
          // Payments, settlements and cancellations close debts; they aren't new ones, so no لك/عليك colour
          const kindTag = x.pays ? t.chipPayment
            : x.kind === "settle" ? t.chipSettle : x.kind === "reversal" ? t.chipCancel : null;
          const quiet = isVoid || x.kind === "reversal" || ps?.done || !isDebtItem(x);
          return (
            <View key={x.id} style={[s.entry, quiet && s.entryQuiet]}>
              <View style={s.entryTop}>
                <View style={s.grow}>
                  <Text style={[ui.name, isVoid && s.struck]} numberOfLines={2}>{kindTag ? `${kindTag}: ${label}` : label}</Text>
                  {/* Recorded by the other person: a lock, and the full reason for screen readers */}
                  <View style={s.meta} accessible accessibilityLabel={byMe ? undefined : `${t.theyAdded(by)}. ${t.onlyTheyCanEdit(by)}`}>
                    {!byMe && <Icon name="lock" size={13} color={colors.textSecondary} />}
                    <Text style={ui.muted}>
                      {`${ago(x.createdAt, t)} · ${byMe ? t.youAdded : t.theyAdded(by)}${isVoid ? ` · ${t.struckTag}` : ""}`}
                    </Text>
                  </View>
                </View>
                {kindTag ? <Text style={[s.amt, { color: colors.textSecondary }]}>{jod(x.amount)}</Text> : (
                  <Text style={[s.amt, { color: mine ? colors.owedToMe : colors.iOwe }]}>
                    {`${mine ? t.owedShort : t.oweShort} ${jod(x.amount)}`}
                  </Text>
                )}
                {byMe && !isVoid && x.kind !== "reversal" && (
                  <Pressable accessibilityRole="button" accessibilityLabel={t.moreFor(label)} onPress={() => more(x, label)} hitSlop={8} style={s.more}>
                    <Icon name="more-vertical" size={20} color={colors.textSecondary} />
                  </Pressable>
                )}
              </View>
              {ps && !ps.done && (
                <Button kind="outline" icon="check" label={t.paidTag} busy={busy === x.id} onPress={() => markPaid(x, ps.left)} />
              )}
              {ps?.done && <Text style={s.paidTag}>{t.paidTag} ✓</Text>}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function Tile({ icon, label, onPress, primary, busy }: { icon: IconName; label: string; onPress: () => void; primary?: boolean; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy: !!busy }} onPress={onPress} disabled={busy}
      style={({ pressed }) => [s.tile, primary && s.tilePrimary, (pressed || busy) && { opacity: 0.8 }]}>
      <Icon name={icon} color={primary ? "#FFFFFF" : colors.text} />
      <Text style={[s.tileText, primary && { color: "#FFFFFF" }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: 18, gap: 14, paddingBottom: 40 },
  pad: { padding: 18 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, padding: 0 },
  grow: { flex: 1, gap: 2 },
  balance: {
    alignItems: "center", gap: 4, padding: 20, borderRadius: 20,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  bigAmt: { fontSize: 36, lineHeight: 50, fontWeight: "800" },
  tiles: { flexDirection: "row", gap: 10 },
  tile: {
    flex: 1, minHeight: 72, alignItems: "center", justifyContent: "center", gap: 6, padding: 10,
    borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  tilePrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  tileText: { fontSize: 14, fontWeight: "700", color: colors.text },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  entry: { gap: 12, padding: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  entryQuiet: { opacity: 0.7 },
  entryTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap" },
  amt: { fontSize: 16, fontWeight: "800", lineHeight: 26 },
  more: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  struck: { textDecorationLine: "line-through" },
  paidTag: {
    alignSelf: "flex-start", fontSize: 13, fontWeight: "700", color: colors.owedToMe,
    backgroundColor: colors.owedToMeBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: "hidden",
  },
});
