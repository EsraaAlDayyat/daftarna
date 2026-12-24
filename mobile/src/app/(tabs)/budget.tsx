// Budget tab (docs/screens/BudgetHome.png): what's left this month, each salary with its
// categories and coloured bars, and the "صرفت" button.
import { budgetMonth, daysLeft, isSpendable, monthKey } from "@daftarna/core/budget";
import { jod } from "@daftarna/core/money";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Bar, LeftAmount, useNow } from "@/screens/budget";
import { Avatar, Button, Card, Chip, Icon, IconButton, more, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

export default function BudgetHome() {
  const { t, me, budgets, budget, setBudgetId, budgetData, repaid } = useApp();
  const now = useNow();
  const setup = () => router.push("/budget/setup");

  if (!budget) {
    return (
      <SafeAreaView style={s.screen} edges={["top"]}>
        <ScrollView contentContainerStyle={s.body}>
          <Text style={ui.h1}>{t.budgetTab}</Text>
          <Card>
            <Text style={ui.h2}>{t.budgetNoneTitle}</Text>
            <Text style={ui.muted}>{t.budgetNoneLine}</Text>
            <Button label={t.budgetCreate} icon="plus" onPress={setup} />
            <Button kind="link" label={t.guidePages.budget.title} onPress={() => router.push({ pathname: "/guide/[topic]", params: { topic: "budget" } })} />
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const month = monthKey(now);
  const m = budgetData ? budgetMonth(budgetData.salaries, budgetData.categories, budgetData.spends, budgetData.moves, month, repaid) : null;
  const shared = budget.members.length > 1;
  const spentShare = m && m.income > 0 ? m.spent / m.income : m && m.spent > 0 ? 1 : 0;

  return (
    <SafeAreaView style={s.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={s.body}>
        <View style={more.between}>
          <View style={more.grow}>
            <Text style={ui.h1} numberOfLines={1}>{budget.name}</Text>
            <Text style={ui.muted}>{t.budgetMonthLine(now, daysLeft(now))}</Text>
          </View>
          {shared ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t.budgetSettings} onPress={() => router.push("/budget/settings")}
              style={({ pressed }) => [s.shared, pressed && ui.btnPressed]}>
              <View style={s.faces}>
                {budget.members.slice(0, 3).map((p) => <Avatar key={p} name={budget.names[p] ?? "؟"} id={p} size={28} />)}
              </View>
              <Text style={s.sharedText}>{t.budgetShared}</Text>
            </Pressable>
          ) : (
            <IconButton name="settings" label={t.budgetSettings} onPress={() => router.push("/budget/settings")} />
          )}
        </View>

        {budgets.length > 1 && (
          <View style={more.wrap}>
            {budgets.map((b) => <Chip key={b.id} label={b.name} selected={b.id === budget.id} onPress={() => setBudgetId(b.id)} />)}
          </View>
        )}

        {!m ? <ActivityIndicator color={colors.primary} /> : (
          <>
            <View style={s.hero} accessible
              accessibilityLabel={`${m.left < 0 ? t.budgetOverForMonth : t.budgetLeftForMonth} ${jod(Math.abs(m.left))}. ${t.budgetSpentOf(jod(m.spent), jod(m.income))}. ${t.budgetFreeOf(jod(m.unallocated))}`}>
              <Text style={s.heroLbl}>{m.left < 0 ? t.budgetOverForMonth : t.budgetLeftForMonth}</Text>
              <Text style={s.heroAmt}>{jod(Math.abs(m.left))}</Text>
              <Bar share={spentShare} state="ok" light />
              <View style={more.between}>
                <Text style={s.heroSmall}>{t.budgetSpentOf(jod(m.spent), jod(m.income))}</Text>
                {m.unallocated !== 0 && <Text style={s.heroSmall}>{t.budgetFreeOf(jod(Math.max(0, m.unallocated)))}</Text>}
              </View>
            </View>

            {m.salaries.length === 0 && (
              <Card>
                <Text style={ui.muted}>{t.budgetNoSalary}</Text>
                <Button label={t.addSalary} icon="plus" onPress={setup} />
              </Card>
            )}

            {m.salaries.map((sm) => {
              const mine = sm.salary.owner === me;
              return (
                <Card key={sm.salary.id}>
                  <Pressable accessibilityRole="button" accessibilityLabel={sm.salary.name} hitSlop={4}
                    onPress={() => router.push({ pathname: "/budget/salary/[id]", params: { id: sm.salary.id } })}
                    style={[more.between, s.salaryHead]}>
                    <Text style={[ui.name, more.grow]} numberOfLines={1}>{sm.salary.name}</Text>
                    <Text style={s.salaryAmt}>{mine ? `${jod(sm.salary.amount)} · ${t.budgetEdit}` : jod(sm.salary.amount)}</Text>
                  </Pressable>
                  {sm.categories.length === 0 && <Text style={ui.muted}>{t.noCategories}</Text>}
                  {sm.categories.map((c) => !isSpendable(c.category) && c.left >= 0 ? (
                    // Fixed (rent, a جمعية): already taken off the salary, nothing to spend
                    <Pressable key={c.category.id} accessibilityRole="button"
                      accessibilityLabel={`${c.category.name}: ${t.fixedLine(jod(c.limit))}`}
                      onPress={() => router.push({ pathname: "/budget/category/[id]", params: { id: c.category.id } })}
                      style={({ pressed }) => [s.fixedRow, pressed && ui.btnPressed]}>
                      <Text style={s.catName} numberOfLines={1}>{c.category.name}</Text>
                      <Text style={s.fixedAmt}>{t.fixedLine(jod(c.limit))}</Text>
                    </Pressable>
                  ) : (
                    <View key={c.category.id} style={s.catRow}>
                      <Pressable accessibilityRole="button"
                        accessibilityLabel={`${c.category.name}: ${c.left < 0 ? t.overAmt(jod(-c.left)) : t.leftAmt(jod(c.left))}`}
                        onPress={() => router.push({ pathname: "/budget/category/[id]", params: { id: c.category.id } })}
                        style={({ pressed }) => [s.cat, pressed && ui.btnPressed]}>
                        <View style={more.between}>
                          <Text style={s.catName} numberOfLines={1}>{c.category.name}</Text>
                          <LeftAmount t={t} left={c.left} state={c.state} />
                        </View>
                        <Bar share={c.share} state={c.state} />
                      </Pressable>
                      {/* One tap to take a spend off this category (fixed ones never get here unless over) */}
                      {isSpendable(c.category) && <Pressable accessibilityRole="button" accessibilityLabel={t.spendFromQuick(c.category.name)} hitSlop={4}
                        onPress={() => router.push({ pathname: "/budget/spend", params: { categoryId: c.category.id } })}
                        style={({ pressed }) => [s.minus, pressed && ui.btnPressed]}>
                        <Icon name="minus" color={colors.primary} />
                      </Pressable>}
                    </View>
                  ))}
                </Card>
              );
            })}

            {m.salaries.length > 0 && <Button kind="link" label={`+ ${t.addSalary}`} onPress={setup} />}
          </>
        )}
      </ScrollView>

      {m && m.salaries.some((x) => x.categories.some((c) => isSpendable(c.category))) && (
        <Pressable accessibilityRole="button" accessibilityLabel={t.spentBtn} onPress={() => router.push("/budget/spend")}
          style={({ pressed }) => [s.fab, pressed && ui.btnPressed]}>
          <Icon name="plus" color="#FFFFFF" />
          <Text style={s.fabText}>{t.spentBtn}</Text>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  // Room at the bottom so the floating button never covers the last category (SPEC item 3)
  body: { padding: 18, gap: 14, paddingBottom: 110 },
  shared: {
    flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 10,
    borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  faces: { flexDirection: "row", gap: -8 },
  sharedText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  hero: { gap: 10, padding: 18, borderRadius: 20, backgroundColor: colors.primary },
  heroLbl: { color: "#FFFFFF", fontSize: 14, textAlign: startAlign },
  heroAmt: { color: "#FFFFFF", fontSize: 34, lineHeight: 46, fontWeight: "800", textAlign: startAlign },
  heroSmall: { color: "#FFFFFF", fontSize: 13 },
  salaryHead: { minHeight: 44 },
  salaryAmt: { fontSize: 14, fontWeight: "700", color: colors.owedToMe },
  fixedRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  fixedAmt: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  catRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  cat: { flex: 1, gap: 6, minHeight: 44, justifyContent: "center" },
  minus: {
    width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.owedToMeBg,
  },
  catName: { fontSize: 15, lineHeight: 24, fontWeight: "700", color: colors.text, flex: 1, textAlign: startAlign },
  fab: {
    position: "absolute", bottom: 18, end: 18, minHeight: 56, paddingHorizontal: 22, borderRadius: 28,
    flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primary,
    shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
  },
  fabText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800" },
});
