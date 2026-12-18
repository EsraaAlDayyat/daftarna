// One salary (docs/screens/BudgetSalary.png): its amount, how much of it is given to categories,
// the categories in order, suggestions, and "الباقي آخر الشهر يروح للتوفير".
// Only its owner edits; everyone else in the budget sees it read-only. id "new" adds a salary.
import { allocation, cleanPayDay, monthKey, nextOrder, prevMonth, rolledToSavings, salaryMonth, type CategoryKind } from "@daftarna/core/budget";
import { filsToInput, jod, parseJod } from "@daftarna/core/money";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { Bar, LeftAmount, leftText, useNow } from "@/screens/budget";
import { Button, Card, Chip, ErrorText, Field, Icon, more, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

export default function SalaryPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, me, myName, backend, budget, budgetData, repaid, toast } = useApp();
  const salary = budgetData?.salaries.find((x) => x.id === id);
  const isNew = id === "new";

  const [name, setName] = useState(salary?.name ?? t.salaryNamePh(myName.trim().split(/\s+/)[0]));
  const [amount, setAmount] = useState(salary ? filsToInput(salary.amount) : "");
  const [payDay, setPayDay] = useState(String(salary?.payDay ?? 25));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const now = useNow();
  // The form follows the saved salary until the owner starts typing
  const [seen, setSeen] = useState(salary);
  if (salary !== seen) {
    setSeen(salary);
    if (salary && seen && salary.id === seen.id) {
      if (salary.name !== seen.name) setName(salary.name);
      if (salary.amount !== seen.amount) setAmount(filsToInput(salary.amount));
      if (salary.payDay !== seen.payDay) setPayDay(String(salary.payDay));
    }
  }

  if (!budget || !budgetData || (!isNew && !salary)) {
    return <Screen title={t.budgetTab} onBack={() => router.back()}><Text style={ui.muted}>{t.budgetNoSalary}</Text></Screen>;
  }

  const fils = parseJod(amount);
  // parseJod reads Arabic digits too; a day is a whole number, so take the dinars part
  const day = cleanPayDay((parseJod(payDay) ?? 0) / 1000);
  const dirty = isNew || !!salary && (name.trim() !== salary.name || fils !== salary.amount || day !== salary.payDay);

  async function save() {
    if (!name.trim()) { setErr(t.nameMissing); return; }
    if (!fils || fils <= 0) { setErr(t.salaryMissing); return; }
    setErr(""); setBusy(true);
    try {
      if (isNew) {
        const s = await backend.addSalary(budget!.id, { name: name.trim().slice(0, 40), amount: fils, payDay: day, rollToSavings: false });
        router.replace({ pathname: "/budget/salary/[id]", params: { id: s.id } });
      } else {
        await backend.updateSalary(budget!.id, salary!.id, { name: name.trim().slice(0, 40), amount: fils, payDay: day });
        toast(t.saved);
      }
    } catch { setErr(t.saveFailed); }
    finally { setBusy(false); }
  }

  if (isNew || !salary) {
    return (
      <Screen title={t.addSalary} onBack={() => router.back()} foot={<Button label={t.save} busy={busy} onPress={() => void save()} />}>
        <Field label={t.salaryName} value={name} onChangeText={setName} maxLength={40} />
        <Field label={`${t.salaryApprox} (${t.jod})`} value={amount} onChangeText={(v) => { setAmount(v); setErr(""); }}
          keyboardType="decimal-pad" placeholder="0.000" ltr />
        <Field label={t.payDay} value={payDay} onChangeText={setPayDay} keyboardType="number-pad" maxLength={2} ltr />
        <ErrorText>{err}</ErrorText>
      </Screen>
    );
  }

  const isOwner = salary.owner === me;
  const sm = salaryMonth(salary, budgetData.categories, budgetData.spends, budgetData.moves, monthKey(now), repaid);
  const last = salaryMonth(salary, budgetData.categories, budgetData.spends, budgetData.moves, prevMonth(monthKey(now)), repaid);
  const rolled = rolledToSavings(last);
  // The owner sees the amount and day as typed, before "حفظ" (bug: the bar used the saved amount)
  const shownAmount = isOwner && fils !== null && fils > 0 ? fils : salary.amount;
  const shownDay = isOwner ? day : salary.payDay;
  const alloc = allocation(shownAmount, sm.allocated);
  const hasSavings = sm.categories.some((c) => c.category.kind === "savings");
  const ownerName = budget.names[salary.owner] ?? "";
  const kindLabel = (k: CategoryKind) => (k === "fixed" ? t.kindFixed : k === "savings" ? t.kindSavings : t.kindVariable);
  const names = new Set(sm.categories.map((c) => c.category.name));
  const ideas = t.suggestedCategories.filter((x) => !names.has(x)).slice(0, 4);

  async function addIdea(idea: string) {
    try {
      const kind: CategoryKind = idea === t.savingsWord ? "savings" : "variable";
      const c = await backend.addCategory(budget!.id, { salaryId: salary!.id, name: idea, amount: 0, kind, order: nextOrder(budgetData!.categories, salary!.id) });
      router.push({ pathname: "/budget/category-edit", params: { id: c.id } });
    } catch { toast(t.tryAgain); }
  }

  function remove() {
    Alert.alert(t.deleteSalaryQ(salary!.name), "", [
      { text: t.no, style: "cancel" },
      { text: t.yesDelete, style: "destructive", onPress: () => {
        backend.deleteSalary(budget!.id, salary!.id).then(() => router.back(), () => toast(t.tryAgain));
      } },
    ]);
  }

  return (
    <Screen title={salary.name} onBack={() => router.back()}
      foot={isOwner && dirty ? (
        <>
          <Text style={more.note}>{t.unsaved}</Text>
          <Button label={t.save} busy={busy} onPress={() => void save()} />
        </>
      ) : undefined}>
      <Text style={ui.muted}>{t.payDayLine(shownDay)}</Text>

      <Card>
        {isOwner ? (
          <>
            <Field label={`${t.salaryApprox} (${t.jod})`} value={amount} onChangeText={(v) => { setAmount(v); setErr(""); }}
              keyboardType="decimal-pad" ltr style={s.bigInput} />
          </>
        ) : (
          <View style={more.between}>
            <Text style={ui.muted}>{t.salaryApprox}</Text>
            <Text style={s.big}>{jod(salary.amount)}</Text>
          </View>
        )}
        <Bar share={alloc.share} state={alloc.over ? "over" : "ok"} />
        <View style={more.between}>
          <Text style={s.alloc}>{t.allocatedAmt(jod(sm.allocated))}</Text>
          {alloc.over
            ? <Text style={[s.free, { color: colors.iOwe }]}>{t.overAllocated(jod(-alloc.free))}</Text>
            : <Text style={s.free}>{t.freeAmt(jod(alloc.free))}</Text>}
        </View>
        {isOwner && (
          <>
            <Field label={t.salaryName} value={name} onChangeText={setName} maxLength={40} />
            <Field label={t.payDay} value={payDay} onChangeText={setPayDay} keyboardType="number-pad" maxLength={2} ltr />
          </>
        )}
        <ErrorText>{err}</ErrorText>
      </Card>

      <View style={more.between}>
        <Text style={ui.h2}>{t.categoriesTitle}</Text>
        {isOwner && <Text style={ui.muted}>{t.categoryOrderHint}</Text>}
      </View>
      <Card style={s.list}>
        {sm.categories.length === 0 && <Text style={ui.muted}>{t.noCategories}</Text>}
        {sm.categories.map((c, i) => (
          <Pressable key={c.category.id} accessibilityRole="button" accessibilityLabel={`${c.category.name}، ${jod(c.category.amount)}، ${leftText(t, c.left)}`}
            onPress={() => router.push({ pathname: "/budget/category/[id]", params: { id: c.category.id } })}
            style={({ pressed }) => [s.cat, i > 0 && s.sep, pressed && ui.btnPressed]}>
            <View style={s.num}><Text style={s.numText}>{i + 1}</Text></View>
            <View style={more.grow}>
              <Text style={ui.name} numberOfLines={1}>{c.category.name}</Text>
              <Text style={ui.muted}>{kindLabel(c.category.kind)}</Text>
            </View>
            <View style={s.amtCol}>
              <Text style={s.amt}>{jod(c.category.amount)}</Text>
              <LeftAmount t={t} left={c.left} state={c.state} size={12} />
            </View>
          </Pressable>
        ))}
        {isOwner && (
          <Button kind="link" label={`+ ${t.newCategory}`}
            onPress={() => router.push({ pathname: "/budget/category-edit", params: { salaryId: salary.id } })} />
        )}
      </Card>

      {isOwner && ideas.length > 0 && (
        <View style={s.section}>
          <Text style={ui.muted}>{t.suggestions}</Text>
          <View style={more.wrap}>
            {ideas.map((x) => <Chip key={x} label={`+ ${x}`} onPress={() => void addIdea(x)} />)}
          </View>
        </View>
      )}

      <Card>
        <View style={more.between}>
          <Text style={[ui.label, more.grow]}>{t.rollToSavings}</Text>
          <Switch value={salary.rollToSavings} disabled={!isOwner}
            accessibilityLabel={t.rollToSavings}
            trackColor={{ true: colors.primary, false: colors.border }}
            onValueChange={(v) => { backend.updateSalary(budget.id, salary.id, { rollToSavings: v }).catch(() => toast(t.tryAgain)); }} />
        </View>
        {salary.rollToSavings && !hasSavings && <Text style={more.warn}>{t.rollNeedsSavings}</Text>}
        {rolled > 0 && <Text style={more.note}>{t.rolledLastMonth(jod(rolled))}</Text>}
        <Text style={more.note}>{t.salaryWhoSees(budget.members.map((p) => budget.names[p] ?? "").filter(Boolean).join(" و"), ownerName)}</Text>
      </Card>

      {isOwner ? <Button kind="danger" label={t.deleteSalary} onPress={remove} />
        : <View style={s.lock}><Icon name="lock" size={16} color={colors.textSecondary} /><Text style={ui.muted}>{t.salaryViewOnly(ownerName)}</Text></View>}
    </Screen>
  );
}

const s = StyleSheet.create({
  big: { fontSize: 26, lineHeight: 36, fontWeight: "800", color: colors.text },
  bigInput: { fontSize: 26, fontWeight: "800" },
  alloc: { fontSize: 14, fontWeight: "700", color: colors.owedToMe },
  free: { fontSize: 14, fontWeight: "700", color: "#8A5A00" },
  list: { gap: 0, paddingVertical: 4 },
  cat: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, minHeight: 56 },
  sep: { borderTopWidth: 1, borderTopColor: colors.border },
  num: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.owedToMeBg, alignItems: "center", justifyContent: "center" },
  numText: { color: colors.primary, fontWeight: "800", fontSize: 15 },
  amtCol: { alignItems: "flex-end", gap: 2 },
  amt: { fontSize: 15, fontWeight: "800", color: colors.text, textAlign: startAlign },
  section: { gap: 8 },
  lock: { flexDirection: "row", alignItems: "center", gap: 8 },
});
