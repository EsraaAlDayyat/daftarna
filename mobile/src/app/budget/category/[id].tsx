// One category this month (docs/screens/BudgetCategory.png): spent against the limit, the three
// choices when it's over (SPEC rule 2), and its spends. Debts made from a spend are shown on it.
import { coverMove, coverOptions, isSpendable, monthKey, salaryMonth } from "@daftarna/core/budget";
import { jod } from "@daftarna/core/money";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { ago } from "@/screens/format";
import { Bar, barColors, LeftAmount, useNow } from "@/screens/budget";
import { Avatar, Button, Card, Icon, more, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

export default function CategoryPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, me, backend, budget, budgetData, repaid, friends, txns, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [leftAlone, setLeftAlone] = useState(false);
  const now = useNow();

  const data = budgetData;
  const cat = data?.categories.find((c) => c.id === id);
  const salary = cat && data?.salaries.find((x) => x.id === cat.salaryId);
  if (!budget || !data || !cat || !salary) {
    return <Screen title={t.budgetTab} onBack={() => router.back()}><Text style={ui.muted}>{t.noCategories}</Text></Screen>;
  }

  const month = monthKey(now);
  const sm = salaryMonth(salary, data.categories, data.spends, data.moves, month, repaid);
  const c = sm.categories.find((x) => x.category.id === cat.id)!;
  const isOwner = salary.owner === me;
  const spendable = isSpendable(cat);
  const need = -c.left;
  const options = need > 0 ? coverOptions(sm, cat.id) : [];
  const fromFree = options.find((o) => o.from === null);
  const fromOthers = options.filter((o) => o.from !== null);
  const nameOf = (catId: string | null) => data.categories.find((x) => x.id === catId)?.name ?? "";
  const ownerName = budget.names[salary.owner] ?? "";
  const debtName = (txnId: string) => {
    const tx = txns.find((x) => x.id === txnId);
    if (!tx) return "";
    const other = tx.creditor === me ? tx.debtor : tx.creditor;
    return friends.find((f) => f.phone === other)?.name ?? "";
  };

  async function cover(from: string | null) {
    const opt = options.find((o) => o.from === from);
    const mv = opt && coverMove(opt, cat!.id, need, month);
    if (!mv) return;
    setBusy(true);
    try { await backend.addMove(budget!.id, mv); toast(t.covered); }
    catch { toast(t.tryAgain); }
    finally { setBusy(false); }
  }

  function chooseOther() {
    // One button per category with money left; the system sheet lists them
    Alert.alert(t.coverQ(jod(need)), "", [
      ...fromOthers.map((o) => ({ text: `${t.fromOther(nameOf(o.from))} · ${t.leftAmt(jod(o.available))}`, onPress: () => void cover(o.from) })),
      { text: t.no, style: "cancel" as const },
    ]);
  }

  function spendMenu(spendId: string) {
    Alert.alert(t.deleteSpendQ, "", [
      { text: t.no, style: "cancel" },
      { text: t.yesDelete, style: "destructive", onPress: () => {
        backend.deleteSpend(budget!.id, spendId).then(() => toast(t.spendDeleted), () => toast(t.tryAgain));
      } },
    ]);
  }

  return (
    <Screen title={cat.name} onBack={() => router.back()}>
      <Text style={ui.muted}>{t.categoryOf(salary.name, jod(c.limit))}</Text>

      {!spendable ? (
        // Fixed (rent, a جمعية): taken off the salary whole, nothing to spend from it
        <Card>
          <View style={more.between}>
            <Text style={ui.muted}>{t.kindFixedShort}</Text>
            <Text style={[s.big, { color: colors.text }]}>{jod(c.limit)}</Text>
          </View>
          <Text style={ui.muted}>{t.fixedDeducted(jod(c.limit))}</Text>
          {c.left < 0 && <Text style={[s.status, { color: colors.iOwe }]}>{t.overBy(jod(-c.left))}</Text>}
          {isOwner && <Button kind="link" label={t.editCategory}
            onPress={() => router.push({ pathname: "/budget/category-edit", params: { id: cat.id } })} />}
        </Card>
      ) : (
      <Card>
        <View style={more.between}>
          <Text style={ui.muted}>{t.spentLbl}</Text>
          <Text style={[s.big, { color: barColors[c.state].text }]}>{jod(c.spent)}</Text>
        </View>
        <Bar share={c.share} state={c.state} />
        {c.left < 0 ? <Text style={[s.status, { color: colors.iOwe }]}>{t.overBy(jod(-c.left))}</Text>
          : <LeftAmount t={t} left={c.left} state={c.state} size={15} />}
        {/* Take a spend off this category and see what's left (ESRAA: «بدي اطرح منه واشوف كم تبقى») */}
        <Button icon="minus" label={t.spendFrom(cat.name)}
          onPress={() => router.push({ pathname: "/budget/spend", params: { categoryId: cat.id } })} />
        {isOwner && <Button kind="link" label={t.editCategory}
          onPress={() => router.push({ pathname: "/budget/category-edit", params: { id: cat.id } })} />}
      </Card>
      )}

      {need > 0 && !leftAlone && (
        <View style={s.cover}>
          <Text style={ui.h2}>{t.coverQ(jod(need))}</Text>
          {!isOwner ? <Text style={ui.muted}>{t.coverOwnerOnly(ownerName)}</Text> : options.length === 0 ? (
            <Text style={ui.muted}>{t.noCover}</Text>
          ) : (
            <View style={s.coverRow}>
              {fromFree && (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void cover(null)}
                  style={({ pressed }) => [s.coverBtn, s.coverMain, pressed && ui.btnPressed]}>
                  <Text style={s.coverMainText}>{t.fromFree}</Text>
                  <Text style={s.coverMainSub}>{t.freeHas(jod(fromFree.available))}</Text>
                </Pressable>
              )}
              {fromOthers.length > 0 && (
                <Pressable accessibilityRole="button" disabled={busy} onPress={chooseOther}
                  style={({ pressed }) => [s.coverBtn, s.coverAlt, pressed && ui.btnPressed]}>
                  <Text style={s.coverAltText}>{t.fromOther(nameOf(fromOthers[0].from))}</Text>
                  <Text style={ui.muted}>{t.leftAmt(jod(fromOthers[0].available))}</Text>
                </Pressable>
              )}
            </View>
          )}
          {isOwner && <Button kind="link" label={t.leaveOver} onPress={() => setLeftAlone(true)} />}
        </View>
      )}

      {(spendable || c.spends.length > 0) && <>
      <View style={more.between}>
        <Text style={ui.h2}>{t.spendsTitle}</Text>
        <Text style={ui.muted}>{t.spendsCount(c.spends.length)}</Text>
      </View>
      {c.spends.length === 0 ? <Text style={ui.muted}>{t.noSpends}</Text> : (
        <Card style={s.list}>
          {c.spends.map((sp, i) => (
            <View key={sp.id} style={[s.spend, i > 0 && s.sep]}>
              <Avatar name={sp.byName || budget.names[sp.by] || "؟"} id={sp.by} size={36} />
              <View style={more.grow}>
                <Text style={ui.name} numberOfLines={1}>{sp.note || cat.name}</Text>
                <Text style={ui.muted}>{`${ago(sp.at, t)} · ${sp.by === me ? t.me : sp.byName || budget.names[sp.by] || ""}`}</Text>
                {sp.debtTxnId && sp.debtAmount ? <Text style={more.note}>{t.spendHasDebt(jod(sp.debtAmount), debtName(sp.debtTxnId))}</Text> : null}
              </View>
              <Text style={more.amt}>{jod(sp.amount)}</Text>
              {sp.by === me && (
                <Pressable accessibilityRole="button" accessibilityLabel={t.deleteSpendQ} onPress={() => spendMenu(sp.id)} hitSlop={6} style={s.menu}>
                  <Icon name="more-horizontal" size={20} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>
          ))}
        </Card>
      )}
      </>}

      {spendable && <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/budget/spend", params: { categoryId: cat.id } })}
        style={({ pressed }) => [s.tip, pressed && ui.btnPressed]}>
        <Icon name="user-plus" color={colors.owedToMe} />
        <Text style={s.tipText}>{t.debtTip}</Text>
      </Pressable>}
    </Screen>
  );
}

const s = StyleSheet.create({
  big: { fontSize: 30, lineHeight: 42, fontWeight: "800" },
  status: { fontSize: 15, fontWeight: "700", textAlign: startAlign },
  cover: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: "#FFF4E3" },
  coverRow: { flexDirection: "row", gap: 10 },
  coverBtn: { flex: 1, minHeight: 60, borderRadius: 14, alignItems: "center", justifyContent: "center", padding: 10 },
  coverMain: { backgroundColor: colors.primary },
  coverMainText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  coverMainSub: { color: "#FFFFFF", fontSize: 12 },
  coverAlt: { backgroundColor: colors.card, borderWidth: 1, borderColor: "#E9C88A" },
  coverAltText: { color: colors.text, fontSize: 15, fontWeight: "800" },
  list: { gap: 0, paddingVertical: 4 },
  spend: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  sep: { borderTopWidth: 1, borderTopColor: colors.border },
  menu: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  tip: { flexDirection: "row", gap: 10, alignItems: "center", padding: 14, borderRadius: 14, backgroundColor: colors.owedToMeBg },
  tipText: { flex: 1, color: colors.owedToMe, fontSize: 14, lineHeight: 22, textAlign: startAlign },
});
