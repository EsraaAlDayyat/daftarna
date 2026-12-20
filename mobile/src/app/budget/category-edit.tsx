// Add or edit a category (salary owner only): name, monthly amount, kind, position, delete.
// ?id= edits one; ?salaryId= adds one at the end of that salary.
import { maxCategoryAmount, nextOrder, reorder, type CategoryKind } from "@daftarna/core/budget";
import { filsToInput, jod, parseJod } from "@daftarna/core/money";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { Button, Chip, ErrorText, Field, more, Screen, styles as ui, useFocusOnOpen } from "@/screens/ui";
import { useApp } from "@/session/AppData";

export default function CategoryEdit() {
  const params = useLocalSearchParams<{ id?: string; salaryId?: string }>();
  const { t, backend, budget, budgetData, toast } = useApp();
  const cat = budgetData?.categories.find((c) => c.id === params.id);
  const salaryId = cat?.salaryId ?? params.salaryId;
  const [name, setName] = useState(cat?.name ?? "");
  const [amount, setAmount] = useState(cat ? filsToInput(cat.amount) : "");
  const [kind, setKind] = useState<CategoryKind>(cat?.kind ?? "variable");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // A new category: cursor in the name field with the keyboard open
  const nameRef = useFocusOnOpen(!cat);

  if (!budget || !budgetData || !salaryId) {
    return <Screen title={t.newCategory} onBack={() => router.back()} close><Text style={ui.muted}>{t.noCategories}</Text></Screen>;
  }

  // The categories may not go over the salary (ESRAA), so this one can take at most what's left
  const salary = budgetData.salaries.find((x) => x.id === salaryId);
  const max = salary ? maxCategoryAmount(salary.amount, budgetData.categories, salaryId, cat?.id) : null;

  async function save() {
    const fils = amount.trim() ? parseJod(amount) : 0;
    if (!name.trim()) { setErr(t.nameMissing); return; }
    if (fils === null || fils < 0) { setErr(t.amountMissing); return; }
    if (max !== null && fils > max && (!cat || fils > cat.amount)) { setErr(t.catOverSalary(jod(max))); return; }
    setErr(""); setBusy(true);
    try {
      const fields = { name: name.trim().slice(0, 40), amount: fils, kind };
      if (cat) await backend.updateCategory(budget!.id, cat.id, fields);
      else await backend.addCategory(budget!.id, { ...fields, salaryId: salaryId!, order: nextOrder(budgetData!.categories, salaryId!) });
      router.back();
    } catch { setErr(t.saveFailed); setBusy(false); }
  }

  async function move(dir: -1 | 1) {
    if (!cat) return;
    try {
      for (const x of reorder(budgetData!.categories, cat.id, dir)) await backend.updateCategory(budget!.id, x.id, { order: x.order });
    } catch { toast(t.tryAgain); }
  }

  function remove() {
    if (!cat) return;
    Alert.alert(t.deleteCategoryQ(cat.name), "", [
      { text: t.no, style: "cancel" },
      { text: t.yesDelete, style: "destructive", onPress: () => {
        backend.deleteCategory(budget!.id, cat.id).then(() => router.back(), () => toast(t.tryAgain));
      } },
    ]);
  }

  return (
    <Screen title={cat ? cat.name : t.newCategory} onBack={() => router.back()} close
      foot={<Button label={t.save} busy={busy} onPress={() => void save()} />}>
      <Field label={t.categoryName} value={name} onChangeText={(v) => { setName(v); setErr(""); }} maxLength={40} ref={nameRef} />
      <Field label={`${t.categoryAmount} (${t.jod})`} hint={max !== null ? t.catLeft(jod(max)) : undefined} value={amount}
        onChangeText={(v) => { setAmount(v); setErr(""); }} keyboardType="decimal-pad" placeholder="0.000" ltr />
      {/* Spend from it, or a fixed amount taken off once a month (ESRAA: «جمعية لا يُطرح منها»).
          Savings stays as it was set at the start */}
      {kind !== "savings" && (
        <View style={s.section}>
          <Text style={ui.label}>{t.kindQ}</Text>
          <View style={more.wrap} accessibilityRole="radiogroup">
            <Chip label={t.kindSpendShort} selected={kind === "variable"} onPress={() => setKind("variable")} />
            <Chip label={t.kindFixedShort} selected={kind === "fixed"} onPress={() => setKind("fixed")} />
          </View>
          <Text style={more.note}>{kind === "fixed" ? t.kindFixedHint : t.kindSpendHint}</Text>
        </View>
      )}
      {cat && (
        <View style={more.footRow}>
          <View style={ui.fill}><Button kind="outline" icon="arrow-up" label={t.moveUp} onPress={() => void move(-1)} /></View>
          <View style={ui.fill}><Button kind="outline" icon="arrow-down" label={t.moveDown} onPress={() => void move(1)} /></View>
        </View>
      )}
      <ErrorText>{err}</ErrorText>
      {cat && <Button kind="danger" label={t.deleteCategory} onPress={remove} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { gap: 8 },
});
