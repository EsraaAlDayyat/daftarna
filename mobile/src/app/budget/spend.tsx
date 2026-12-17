// "صرفت" (docs/screens/BudgetSpend.png): the last three spends as one-tap buttons, then amount,
// category (grouped by salary), an optional note, and optionally a friend's part as a debt.
import { budgetMonth, categoryMonth, monthKey, quickSpends, type QuickSpend } from "@daftarna/core/budget";
import { manualTxn } from "@daftarna/core/ledger";
import { jod, parseJod } from "@daftarna/core/money";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { barColors, leftText, useNow } from "@/screens/budget";
import { Avatar, Button, Chip, ErrorText, IconButton, more, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

/** When the spend is saved (not when the screen opened). */
const spentAt = () => Date.now();

export default function Spend() {
  const params = useLocalSearchParams<{ categoryId?: string }>();
  const { t, me, myName, backend, budget, budgetData, repaid, friends, toast } = useApp();
  const [amount, setAmount] = useState("");
  const [catId, setCatId] = useState<string | null>(params.categoryId ?? null);
  const [note, setNote] = useState("");
  const [withDebt, setWithDebt] = useState(false);
  const [friend, setFriend] = useState<string | null>(null);
  const [part, setPart] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const now = useNow();

  const month = monthKey(now);
  const data = budgetData;
  const m = useMemo(() => data ? budgetMonth(data.salaries, data.categories, data.spends, data.moves, month, repaid) : null, [data, month, repaid]);
  const quick = useMemo(() => data ? quickSpends(data.spends, me, data.categories) : [], [data, me]);
  const people = useMemo(() => [...friends].sort((a, b) => (b.lastAt ?? 0) - (a.lastAt ?? 0)).slice(0, 8), [friends]);

  if (!budget || !data || !m) {
    return <SafeAreaView style={s.screen}><View style={s.head}><IconButton name="x" label={t.close} onPress={() => router.back()} /></View></SafeAreaView>;
  }

  const fils = parseJod(amount);
  const partFils = parseJod(part);
  const cat = data.categories.find((c) => c.id === catId) ?? null;
  const catName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? "";
  // What the category will look like once this is saved
  const after = cat && fils && fils > 0
    ? categoryMonth(cat, [...data.spends, { id: "new", categoryId: cat.id, amount: fils, note: "", by: me, byName: "", at: now }], data.moves, month, repaid)
    : null;

  async function save(q?: QuickSpend) {
    const b = budget!;
    const categoryId = q?.categoryId ?? catId;
    const value = q?.amount ?? fils;
    if (!value || value <= 0) { setErr(t.amountMissing); return; }
    if (!categoryId) { setErr(t.pickCategory); return; }
    let debt;
    if (!q && withDebt) {
      if (!friend) { setErr(t.pickWhoFirst); return; }
      if (!partFils || partFils <= 0) { setErr(t.amountMissing); return; }
      if (partFils > value) { setErr(t.debtTooBig); return; }
      debt = manualTxn("iLentHim", me, friend, partFils, t.debtFromSpend(catName(categoryId), note.trim()), myName);
    }
    setErr(""); setBusy(true);
    try {
      await backend.addSpend(b.id, { categoryId, amount: value, note: (q?.note ?? note).trim().slice(0, 80), at: spentAt() }, debt);
      toast(q ? t.quickSaved(catName(categoryId), jod(value)) : t.spendSaved);
      router.back();
    } catch {
      setErr(t.saveFailed);
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={ui.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={s.head}>
            <Text style={ui.h1}>{t.spentBtn}</Text>
            <IconButton name="x" label={t.close} onPress={() => router.back()} />
          </View>

          {quick.length > 0 && (
            <View style={s.section}>
              <Text style={ui.muted}>{t.quickRepeat}</Text>
              <View style={more.wrap}>
                {quick.map((q) => (
                  <Chip key={`${q.categoryId}-${q.amount}`} label={`${catName(q.categoryId)} ${jod(q.amount)}`} onPress={() => { if (!busy) void save(q); }} />
                ))}
              </View>
            </View>
          )}

          <View style={s.amountBox}>
            <Text style={ui.muted}>{t.howMuch}</Text>
            <TextInput
              value={amount} onChangeText={(v) => { setAmount(v); setErr(""); }}
              keyboardType="decimal-pad" placeholder="0.000" placeholderTextColor={colors.border}
              style={s.amountInput} accessibilityLabel={`${t.howMuch} (${t.jod})`} autoFocus
            />
            {fils ? <Text style={ui.muted}>{jod(fils)}</Text> : null}
          </View>

          <Text style={ui.label}>{t.onWhat}</Text>
          {m.salaries.filter((sm) => sm.categories.length > 0).map((sm) => (
            <View key={sm.salary.id} style={s.section}>
              <Text style={ui.muted}>{t.fromSalary(sm.salary.name)}</Text>
              <View style={more.wrap}>
                {sm.categories.map((c) => {
                  const on = catId === c.category.id;
                  return (
                    <Pressable key={c.category.id} accessibilityRole="radio" accessibilityState={{ selected: on }}
                      accessibilityLabel={`${c.category.name}، ${leftText(t, c.left)}`}
                      onPress={() => { setCatId(c.category.id); setErr(""); }}
                      style={({ pressed }) => [s.cat, on && s.catOn, pressed && ui.btnPressed]}>
                      <Text style={s.catName}>{c.category.name}</Text>
                      <Text style={[s.catLeft, { color: barColors[c.state].text }]}>{leftText(t, c.left)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}

          <View style={ui.field}>
            <Text style={ui.label}>{`${t.spendNote} `}<Text style={ui.muted}>{`(${t.optional})`}</Text></Text>
            <TextInput value={note} onChangeText={setNote} placeholder={t.spendNotePh} placeholderTextColor={colors.textSecondary}
              maxLength={80} style={[ui.input, { textAlign: startAlign }]} accessibilityLabel={t.spendNote} />
          </View>

          <Chip label={t.partAsDebt} selected={withDebt} onPress={() => setWithDebt((x) => !x)} />
          {withDebt && (
            <View style={s.section}>
              <Text style={ui.label}>{t.debtOnWho}</Text>
              <View style={more.wrap}>
                {people.map((f) => (
                  <Chip key={f.phone} label={f.name} selected={friend === f.phone} onPress={() => { setFriend(f.phone); setErr(""); }}
                    lead={<Avatar name={f.name} id={f.phone} size={28} />} />
                ))}
              </View>
              <Text style={ui.label}>{t.debtPart}</Text>
              <TextInput value={part} onChangeText={(v) => { setPart(v); setErr(""); }} keyboardType="decimal-pad" placeholder="0.000"
                placeholderTextColor={colors.border} style={[ui.input, s.ltr]} accessibilityLabel={`${t.debtPart} (${t.jod})`} />
            </View>
          )}

          {after && cat && (
            <Text style={[s.after, after.left < 0 && s.afterOver]} accessibilityLiveRegion="polite">
              {after.left < 0 ? t.afterSpendOver(cat.name, jod(-after.left)) : t.afterSpendLeft(cat.name, jod(after.left))}
            </Text>
          )}

          <ErrorText>{err}</ErrorText>
          <Button label={cat && fils ? t.recordSpend(jod(fils), cat.name) : t.recordSpendPlain} busy={busy} onPress={() => void save()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: 18, gap: 16, paddingBottom: 40 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  section: { gap: 8 },
  amountBox: { alignItems: "center", gap: 2 },
  amountInput: { fontSize: 40, fontWeight: "800", color: colors.text, textAlign: "center", writingDirection: "ltr", minWidth: 200, paddingVertical: 4 },
  cat: {
    minHeight: 52, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.card, justifyContent: "center",
  },
  catOn: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.owedToMeBg },
  catName: { fontSize: 15, fontWeight: "700", color: colors.text, textAlign: startAlign },
  catLeft: { fontSize: 12, fontWeight: "600", textAlign: startAlign },
  ltr: { writingDirection: "ltr", textAlign: startAlign },
  after: {
    fontSize: 14, fontWeight: "700", color: colors.owedToMe, backgroundColor: colors.owedToMeBg,
    padding: 12, borderRadius: 12, overflow: "hidden", textAlign: startAlign,
  },
  afterOver: { color: colors.iOwe, backgroundColor: colors.iOweBg },
});
