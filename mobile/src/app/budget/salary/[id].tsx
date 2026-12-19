// One salary (docs/screens/BudgetSalary.png), for reading: amount, how much of it the categories
// take, and the categories with what's left. The owner edits the salary from the pencil, and a
// category's monthly amount by tapping it.
import { allocation, isSpendable, monthKey, prevMonth, prevMonthStart, rolledToSavings, salaryMonth } from "@daftarna/core/budget";
import { filsToInput, jod, parseJod } from "@daftarna/core/money";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Bar, LeftAmount, leftText, useNow } from "@/screens/budget";
import { Button, Card, Icon, IconButton, more, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

/** A category's monthly amount, typed in place and saved when the box loses focus. */
function AmountBox({ value, label, onSave }: { value: number; label: string; onSave: (fils: number) => void }) {
  const [text, setText] = useState(filsToInput(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) { setSeen(value); setText(filsToInput(value)); }
  return (
    <TextInput value={text} onChangeText={setText} keyboardType="decimal-pad" selectTextOnFocus
      accessibilityLabel={label} style={s.amtInput}
      onEndEditing={() => {
        const f = parseJod(text);
        if (f === null || f < 0) { setText(filsToInput(value)); return; }
        if (f !== value) onSave(f);
      }} />
  );
}

export default function SalaryPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, me, backend, budget, budgetData, repaid, toast } = useApp();
  const now = useNow();
  const salary = budgetData?.salaries.find((x) => x.id === id);

  if (!budget || !budgetData || !salary) {
    return <Screen title={t.budgetTab} onBack={() => router.back()}><Text style={ui.muted}>{t.budgetNoSalary}</Text></Screen>;
  }

  const isOwner = salary.owner === me;
  const sm = salaryMonth(salary, budgetData.categories, budgetData.spends, budgetData.moves, monthKey(now), repaid);
  // Only for a month the salary was there for from its first day
  const rolled = salary.createdAt >= prevMonthStart(now) ? 0 : rolledToSavings(salaryMonth(salary, budgetData.categories, budgetData.spends, budgetData.moves, prevMonth(monthKey(now)), repaid));
  const alloc = allocation(salary.amount, sm.allocated);
  const ownerName = budget.names[salary.owner] ?? "";

  const saveAmount = (catId: string, fils: number) => {
    backend.updateCategory(budget.id, catId, { amount: fils }).then(() => toast(t.saved), () => toast(t.tryAgain));
  };

  return (
    <Screen title={salary.name} onBack={() => router.back()}
      action={isOwner ? <IconButton name="edit-2" label={t.editSalary} onPress={() => router.push({ pathname: "/budget/salary-edit", params: { id: salary.id } })} /> : undefined}>
      <Text style={ui.muted}>{t.payDayLine(salary.payDay)}</Text>

      <Card>
        <View style={more.between}>
          <Text style={ui.muted}>{t.salaryApprox}</Text>
          <Text style={s.big}>{jod(salary.amount)}</Text>
        </View>
        <Bar share={alloc.share} state={alloc.over ? "over" : "ok"} />
        <View style={more.between}>
          <Text style={s.alloc}>{t.allocatedAmt(jod(sm.allocated))}</Text>
          {alloc.over
            ? <Text style={[s.free, { color: colors.iOwe }]}>{t.overAllocated(jod(-alloc.free))}</Text>
            : <Text style={s.free}>{t.freeAmt(jod(alloc.free))}</Text>}
        </View>
        {rolled > 0 && <Text style={more.note}>{t.rolledLastMonth(jod(rolled))}</Text>}
      </Card>

      <Text style={ui.h2}>{t.categoriesTitle}</Text>
      <Card style={s.list}>
        {sm.categories.length === 0 && <Text style={ui.muted}>{t.noCategories}</Text>}
        {sm.categories.map((c, i) => (
          <View key={c.category.id} style={[s.cat, i > 0 && s.sep]}>
            <Pressable accessibilityRole="button"
              accessibilityLabel={`${c.category.name}، ${!isSpendable(c.category) && c.left >= 0 ? t.kindFixedShort : leftText(t, c.left)}`}
              onPress={() => router.push({ pathname: "/budget/category/[id]", params: { id: c.category.id } })}
              style={({ pressed }) => [s.catTap, pressed && ui.btnPressed]}>
              <Text style={ui.name} numberOfLines={1}>{c.category.name}</Text>
              {!isSpendable(c.category) && c.left >= 0
                ? <Text style={ui.muted}>{t.kindFixedShort}</Text>
                : <LeftAmount t={t} left={c.left} state={c.state} size={13} />}
            </Pressable>
            {isOwner
              ? <AmountBox value={c.category.amount} label={t.editAmountOf(c.category.name)} onSave={(f) => saveAmount(c.category.id, f)} />
              : <Text style={s.amt}>{jod(c.category.amount)}</Text>}
          </View>
        ))}
        {isOwner && (
          <Button kind="link" label={`+ ${t.newCategory}`}
            onPress={() => router.push({ pathname: "/budget/category-edit", params: { salaryId: salary.id } })} />
        )}
      </Card>

      {!isOwner && (
        <View style={s.lock}><Icon name="lock" size={16} color={colors.textSecondary} /><Text style={ui.muted}>{t.salaryViewOnly(ownerName)}</Text></View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  big: { fontSize: 26, lineHeight: 36, fontWeight: "800", color: colors.text },
  alloc: { fontSize: 14, fontWeight: "700", color: colors.owedToMe },
  free: { fontSize: 14, fontWeight: "700", color: "#8A5A00" },
  list: { gap: 0, paddingVertical: 4 },
  cat: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, minHeight: 60 },
  catTap: { flex: 1, gap: 2, minHeight: 44, justifyContent: "center" },
  sep: { borderTopWidth: 1, borderTopColor: colors.border },
  amt: { fontSize: 15, fontWeight: "800", color: colors.text, textAlign: startAlign },
  amtInput: {
    width: 110, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10,
    fontSize: 16, fontWeight: "800", color: colors.text, writingDirection: "ltr", textAlign: "center", backgroundColor: colors.background,
  },
  lock: { flexDirection: "row", alignItems: "center", gap: 8 },
});
