// One-screen start (ESRAA: the budget was hard to use): the salary, then the categories picked
// from suggestions with their amounts, all on one page. Also used for "+ راتب جديد".
import { allocation, nextOrder, setupCategories, type CategoryKind } from "@daftarna/core/budget";
import { jod, parseJod } from "@daftarna/core/money";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Bar } from "@/screens/budget";
import { Button, ErrorText, Field, Icon, more, Screen, styles as ui, useFocusOnOpen } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

interface Row { name: string; kind: CategoryKind; on: boolean; amount: string }

export default function BudgetSetup() {
  const { t, me, myName, backend, budget, budgetData } = useApp();
  const first = myName.trim().split(/\s+/)[0];
  // A second salary of mine gets a number, so the two can be told apart
  const mine = (budgetData?.salaries ?? []).filter((x) => x.owner === me).length;
  const defaultName = mine ? `${t.salaryNamePh(first)} ${mine + 1}` : t.salaryNamePh(first);
  const [salary, setSalary] = useState("");
  // ESRAA: name the salary while adding it (راتبي، راتب زوجي، عمل إضافي…)
  const [salaryName, setSalaryName] = useState(defaultName);
  const otherRef = useRef<ComponentRef<typeof TextInput>>(null);
  const salaryRef = useFocusOnOpen();
  const [rows, setRows] = useState<Row[]>(() => t.starterCategories.map((c) => ({ name: c.name, kind: c.kind, on: false, amount: "" })));
  const [other, setOther] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const fils = parseJod(salary);
  const picked = rows.filter((r) => r.on);
  const total = picked.reduce((sum, r) => sum + Math.max(0, parseJod(r.amount) ?? 0), 0);
  const alloc = allocation(fils ?? 0, total);

  const set = (i: number, patch: Partial<Row>) => { setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r))); setErr(""); };
  function addOther() {
    const name = other.trim();
    if (!name) return;
    setRows((rs) => (rs.some((r) => r.name === name) ? rs.map((r) => (r.name === name ? { ...r, on: true } : r)) : [...rs, { name, kind: "variable", on: true, amount: "" }]));
    setOther("");
    // Keep the cursor here so the next category can be typed straight away
    otherRef.current?.focus();
  }

  async function save() {
    if (!fils || fils <= 0) { setErr(t.salaryMissing); return; }
    if (!picked.length) { setErr(t.setupNeedOne); return; }
    if (alloc.over) { setErr(t.setupOverBlock(jod(-alloc.free))); return; }
    setErr(""); setBusy(true);
    try {
      const b = budget ?? await backend.createBudget(t.budgetDefaultName);
      const name = salaryName.trim().slice(0, 40) || defaultName;
      const s = await backend.addSalary(b.id, { name, amount: fils, payDay: 1, rollToSavings: picked.some((r) => r.kind === "savings") });
      const start = nextOrder(budgetData?.categories ?? [], s.id);
      const cats = setupCategories(s.id, picked.map((r) => ({ name: r.name, kind: r.kind, amount: parseJod(r.amount) ?? 0 })), start);
      for (const c of cats) await backend.addCategory(b.id, c);
      router.back();
    } catch {
      setErr(t.saveFailed);
      setBusy(false);
    }
  }

  return (
    <Screen title={t.setupTitle} onBack={() => router.back()} close foot={<Button label={t.setupDone} busy={busy} onPress={() => void save()} />}>
      <View style={s.amountBox}>
        <Text style={ui.label}>{t.setupSalaryQ}</Text>
        <TextInput ref={salaryRef} value={salary} onChangeText={(v) => { setSalary(v); setErr(""); }} keyboardType="decimal-pad" placeholder="0.000"
          placeholderTextColor={colors.border} style={s.amountInput} accessibilityLabel={`${t.setupSalaryQ} (${t.jod})`} />
      </View>
      <Field label={t.salaryName} value={salaryName} onChangeText={setSalaryName} placeholder={defaultName} maxLength={40} />

      <Text style={ui.label}>{t.setupPick}</Text>
      <Text style={more.note}>{t.setupKindHint}</Text>
      <View style={s.list}>
        {rows.map((r, i) => (
          <View key={r.name} style={[s.row, r.on && s.rowOn]}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: r.on }} accessibilityLabel={r.name}
              onPress={() => set(i, { on: !r.on })} style={s.check}>
              <View style={[s.box, r.on && s.boxOn]}>{r.on && <Icon name="check" size={16} color="#FFFFFF" />}</View>
              <Text style={s.name} numberOfLines={1}>{r.name}</Text>
            </Pressable>
            {r.on && r.kind !== "savings" && (
              <Pressable accessibilityRole="button"
                accessibilityLabel={t.kindToggle(r.name, r.kind === "fixed" ? t.kindFixedShort : t.kindSpendShort)}
                onPress={() => set(i, { kind: r.kind === "fixed" ? "variable" : "fixed" })}
                style={({ pressed }) => [s.kind, r.kind === "fixed" && s.kindFixed, pressed && ui.btnPressed]}>
                <Text style={[s.kindText, r.kind === "fixed" && s.kindTextFixed]}>{r.kind === "fixed" ? t.kindFixedShort : t.kindSpendShort}</Text>
              </Pressable>
            )}
            {r.on && (
              <TextInput value={r.amount} onChangeText={(v) => set(i, { amount: v })} keyboardType="decimal-pad" placeholder="0"
                placeholderTextColor={colors.textSecondary} style={s.catInput} accessibilityLabel={t.editAmountOf(r.name)} />
            )}
          </View>
        ))}
      </View>

      <View style={s.otherRow}>
        <View style={ui.fill}>
          <Field ref={otherRef} label={t.newCategory} value={other} onChangeText={setOther} placeholder={t.setupOtherPh} maxLength={40}
            onSubmitEditing={addOther} returnKeyType="done" submitBehavior="submit" />
        </View>
        <View style={s.addBtn}><Button kind="outline" label={t.setupAdd} onPress={addOther} /></View>
      </View>

      {fils ? (
        <View style={s.sum}>
          <Bar share={alloc.share} state={alloc.over ? "over" : "ok"} />
          <Text style={[more.note, alloc.over && { color: colors.iOwe }]}>
            {alloc.over ? t.setupOver(jod(-alloc.free)) : t.setupLeft(jod(alloc.free))}
          </Text>
        </View>
      ) : null}
      <ErrorText>{err}</ErrorText>
    </Screen>
  );
}

const s = StyleSheet.create({
  amountBox: { alignItems: "center", gap: 4 },
  amountInput: { fontSize: 40, fontWeight: "800", color: colors.text, textAlign: "center", writingDirection: "ltr", minWidth: 200, paddingVertical: 4 },
  list: { gap: 8 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingEnd: 10,
    borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  rowOn: { borderColor: colors.primary },
  check: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  name: { flex: 1, fontSize: 16, fontWeight: "700", color: colors.text, textAlign: startAlign },
  catInput: {
    width: 110, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10,
    fontSize: 17, fontWeight: "700", color: colors.text, writingDirection: "ltr", textAlign: "center",
  },
  // Tap to switch between "للصرف" and "ثابت"
  kind: {
    minHeight: 44, minWidth: 64, paddingHorizontal: 10, borderRadius: 22, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.owedToMeBg,
  },
  kindFixed: { borderColor: colors.border, backgroundColor: colors.background },
  kindText: { fontSize: 14, fontWeight: "700", color: colors.owedToMe },
  kindTextFixed: { color: colors.textSecondary },
  otherRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  addBtn: { minWidth: 96 },
  sum: { gap: 6 },
});
