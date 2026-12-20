// Edit a salary (its owner, from the pencil on the salary page): name, amount, pay day, delete.
import { allocation, cleanPayDay } from "@daftarna/core/budget";
import { filsToInput, jod, parseJod } from "@daftarna/core/money";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Text } from "react-native";

import { Button, ErrorText, Field, more, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export default function SalaryEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, backend, budget, budgetData, toast } = useApp();
  const salary = budgetData?.salaries.find((x) => x.id === id);
  const [name, setName] = useState(salary?.name ?? "");
  const [amount, setAmount] = useState(salary ? filsToInput(salary.amount) : "");
  const [payDay, setPayDay] = useState(String(salary?.payDay ?? 1));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (!budget || !budgetData || !salary) {
    return <Screen title={t.editSalary} onBack={() => router.back()} close><Text style={ui.muted}>{t.budgetNoSalary}</Text></Screen>;
  }

  const fils = parseJod(amount);
  const allocated = budgetData.categories.filter((c) => c.salaryId === salary.id).reduce((sum, c) => sum + c.amount, 0);
  const alloc = allocation(fils ?? 0, allocated);

  async function save() {
    if (!name.trim()) { setErr(t.nameMissing); return; }
    if (!fils || fils <= 0) { setErr(t.salaryMissing); return; }
    if (alloc.over) { setErr(t.salaryBelowCats(jod(allocated))); return; }
    setErr(""); setBusy(true);
    try {
      // parseJod reads Arabic digits too; a day is a whole number, so take the dinars part
      const day = cleanPayDay((parseJod(payDay) ?? 0) / 1000);
      await backend.updateSalary(budget!.id, salary!.id, { name: name.trim().slice(0, 40), amount: fils, payDay: day });
      toast(t.saved);
      router.back();
    } catch { setErr(t.saveFailed); setBusy(false); }
  }

  function remove() {
    Alert.alert(t.deleteSalaryQ(salary!.name), "", [
      { text: t.no, style: "cancel" },
      { text: t.yesDelete, style: "destructive", onPress: () => {
        backend.deleteSalary(budget!.id, salary!.id).then(() => router.dismissAll(), () => toast(t.tryAgain));
      } },
    ]);
  }

  return (
    <Screen title={t.editSalary} onBack={() => router.back()} close foot={<Button label={t.save} busy={busy} onPress={() => void save()} />}>
      <Field label={`${t.salaryApprox} (${t.jod})`} value={amount} onChangeText={(v) => { setAmount(v); setErr(""); }}
        keyboardType="decimal-pad" placeholder="0.000" ltr autoFocus />
      {fils ? (
        <Text style={[more.note, alloc.over && { color: colors.iOwe }]}>
          {alloc.over ? t.overAllocated(jod(-alloc.free)) : t.freeAmt(jod(alloc.free))}
        </Text>
      ) : null}
      <Field label={t.salaryName} value={name} onChangeText={setName} maxLength={40} />
      <Field label={t.payDay} value={payDay} onChangeText={setPayDay} keyboardType="number-pad" maxLength={2} ltr />
      <ErrorText>{err}</ErrorText>
      <Button kind="danger" label={t.deleteSalary} onPress={remove} />
    </Screen>
  );
}
