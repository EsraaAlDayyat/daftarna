// Budget settings: the options that used to sit on every screen. Who shares the budget (the
// owner adds friends by phone and can take them out; anyone else can leave), and, for each of my
// salaries, whether the month's leftovers go to savings.
import { isLocalId, type Phone } from "@daftarna/core/phone";
import { router } from "expo-router";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { Avatar, Button, Chip, Icon, more, Row, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export default function BudgetSettings() {
  const { t, me, backend, budget, budgetData, friends, toast } = useApp();
  if (!budget) return <Screen title={t.budgetSettings} onBack={() => router.back()}><Text style={ui.muted}>{t.budgetNoneLine}</Text></Screen>;

  const isOwner = budget.owner === me;
  const mySalaries = (budgetData?.salaries ?? []).filter((x) => x.owner === me);
  const nameOf = (p: Phone) => (p === me ? t.me : budget.names[p] ?? friends.find((f) => f.phone === p)?.name ?? p);
  // Name-only friends have no phone to sign in with, so they can't record anything
  const canAdd = friends.filter((f) => !isLocalId(f.phone) && !budget.members.includes(f.phone));

  function add(phone: Phone, name: string) {
    backend.addBudgetMember(budget!.id, { phone, name }).catch(() => toast(t.tryAgain));
  }

  function remove(p: Phone) {
    Alert.alert(t.removeFromBudgetQ(nameOf(p)), "", [
      { text: t.no, style: "cancel" },
      { text: t.yesRemove, style: "destructive", onPress: () => { backend.removeBudgetMember(budget!.id, p).catch(() => toast(t.tryAgain)); } },
    ]);
  }

  function leave() {
    Alert.alert(t.leaveBudgetQ, "", [
      { text: t.no, style: "cancel" },
      { text: t.leaveBudget, style: "destructive", onPress: () => {
        backend.leaveBudget(budget!.id).then(() => router.back(), () => toast(t.tryAgain));
      } },
    ]);
  }

  return (
    <Screen title={t.budgetSettings} onBack={() => router.back()}>
      {mySalaries.length > 0 && (
        <View style={s.section}>
          <Text style={ui.h2}>{t.savingsSection}</Text>
          {mySalaries.map((sal) => {
            const hasSavings = budgetData!.categories.some((c) => c.salaryId === sal.id && c.kind === "savings");
            return (
              <View key={sal.id} style={s.section}>
                <View style={more.between}>
                  <Text style={[ui.label, ui.fill]}>{mySalaries.length > 1 ? `${t.rollToSavings} (${sal.name})` : t.rollToSavings}</Text>
                  <Switch value={sal.rollToSavings} accessibilityLabel={t.rollToSavings}
                    trackColor={{ true: colors.primary, false: colors.border }}
                    onValueChange={(v) => { backend.updateSalary(budget.id, sal.id, { rollToSavings: v }).catch(() => toast(t.tryAgain)); }} />
                </View>
                {sal.rollToSavings && !hasSavings && <Text style={more.warn}>{t.rollNeedsSavings}</Text>}
              </View>
            );
          })}
        </View>
      )}

      <Text style={ui.h2}>{t.budgetMembers}</Text>
      <Text style={more.note}>{t.budgetMembersHint}</Text>
      {budget.members.map((p) => (
        <Row key={p} end={isOwner && p !== me ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t.removeFromBudgetQ(nameOf(p))} onPress={() => remove(p)} hitSlop={6} style={s.end}>
            <Icon name="more-horizontal" size={20} color={colors.textSecondary} />
          </Pressable>
        ) : undefined}>
          <Avatar name={budget.names[p] ?? "؟"} id={p} />
          <View style={more.grow}>
            <Text style={ui.name}>{nameOf(p)}</Text>
            {p === budget.owner && <Text style={ui.muted}>{t.budgetOwner}</Text>}
          </View>
        </Row>
      ))}

      {isOwner && (
        <View style={s.section}>
          <Text style={ui.label}>{t.addBudgetMember}</Text>
          {canAdd.length === 0 ? <Text style={ui.muted}>{t.budgetNeedsApp}</Text> : (
            <View style={more.wrap}>
              {canAdd.map((f) => (
                <Chip key={f.phone} label={`+ ${f.name}`} onPress={() => add(f.phone, f.name)}
                  lead={<Avatar name={f.name} id={f.phone} size={28} />} />
              ))}
            </View>
          )}
        </View>
      )}

      {!isOwner && <Button kind="danger" label={t.leaveBudget} onPress={leave} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { gap: 8 },
  end: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
