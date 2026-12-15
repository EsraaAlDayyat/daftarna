// New debt (docs/screens/QuickAdd.png): which side, how much, with whom, on what.
import { findDuplicateDebt } from "@daftarna/core/activity";
import { manualTxn, type ManualAction } from "@daftarna/core/ledger";
import { jod, parseJod } from "@daftarna/core/money";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ago } from "@/screens/format";
import { Avatar, Button, Chip, ErrorText, IconButton, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

const FEW = 6;

export default function NewDebt() {
  const params = useLocalSearchParams<{ side?: string; phone?: string }>();
  const { t, me, myName, friends, backend, toast } = useApp();
  // "in": they owe me (I paid for them). "out": I owe them (they paid for me).
  const [side, setSide] = useState<"in" | "out">(params.side === "out" ? "out" : "in");
  const [who, setWho] = useState<string | null>(params.phone ?? null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  // Back from "شخص آخر" with the new friend chosen (adjusting state while rendering, not in an effect)
  const [seenPhone, setSeenPhone] = useState(params.phone);
  if (params.phone !== seenPhone) {
    setSeenPhone(params.phone);
    if (params.phone) setWho(params.phone);
  }

  const fils = parseJod(amount);
  // Most recent first, and the chosen person always visible
  const people = useMemo(() => {
    const sorted = [...friends].sort((a, b) => (b.lastAt ?? 0) - (a.lastAt ?? 0) || a.name.localeCompare(b.name, "ar"));
    if (all) return sorted;
    const few = sorted.slice(0, FEW);
    const picked = sorted.find((f) => f.phone === who);
    return picked && !few.includes(picked) ? [picked, ...few.slice(0, FEW - 1)] : few;
  }, [friends, all, who]);

  async function record(sure = false) {
    if (!who) { setErr(t.pickWhoFirst); return; }
    if (!fils || fils <= 0) { setErr(t.amountMissing); return; }
    const f = friends.find((x) => x.phone === who);
    const action: ManualAction = side === "in" ? "iLentHim" : "hePaidMe";
    const draft = manualTxn(action, me, who, fils, note.trim(), myName);
    // The other person may have recorded the same debt already: ask before saving it twice
    if (!sure && f) {
      const dup = findDuplicateDebt(f.txns, draft);
      if (dup) {
        Alert.alert(t.newDebt, t.dupBy(dup.createdBy === me ? null : dup.createdByName || f.name, jod(dup.amount), dup.note, ago(dup.createdAt, t)), [
          { text: t.dupSame, onPress: () => { toast(t.dupSkipped); router.back(); } },
          { text: t.dupNew, onPress: () => void record(true) },
        ]);
        return;
      }
    }
    setErr(""); setBusy(true);
    try {
      await backend.addTxns([draft]);
      toast(t.recorded);
      router.back();
    } catch {
      setErr(t.saveFailed);
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={s.head}>
            <Text style={ui.h1}>{t.newDebt}</Text>
            <IconButton name="x" label={t.close} onPress={() => router.back()} />
          </View>

          <View style={s.seg} accessibilityRole="radiogroup">
            {(["in", "out"] as const).map((x) => {
              const on = side === x;
              return (
                <Pressable key={x} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setSide(x)}
                  style={[s.segBtn, on && s.segOn]}>
                  <Text style={[s.segLbl, on && s.segLblOn]}>{x === "in" ? t.theyOweMeTab : t.iOweThemTab}</Text>
                  <Text style={[s.segHint, on && s.segLblOn]}>{x === "in" ? t.theyOweMeHint : t.iOweThemHint}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={s.amountBox}>
            <Text style={ui.muted}>{`${t.amount} (${t.jod})`}</Text>
            <TextInput
              value={amount} onChangeText={(v) => { setAmount(v); setErr(""); }}
              keyboardType="decimal-pad" placeholder="0.000" placeholderTextColor={colors.border}
              style={s.amountInput} accessibilityLabel={`${t.amount} (${t.jod})`} autoFocus={!!params.phone}
            />
            {fils ? <Text style={ui.muted}>{jod(fils)}</Text> : null}
          </View>

          <Text style={ui.label}>{t.withWho}</Text>
          <View style={s.people}>
            {people.map((f) => (
              <Chip key={f.phone} label={f.name} selected={who === f.phone} onPress={() => { setWho(f.phone); setErr(""); }}
                lead={<Avatar name={f.name} id={f.phone} size={28} />} />
            ))}
            {!all && friends.length > FEW && <Chip label={t.seeAll} onPress={() => setAll(true)} />}
            <Chip label={t.someoneElse} onPress={() => router.push({ pathname: "/add-friend", params: { side } })} />
          </View>

          <View style={s.field}>
            <Text style={ui.label}>{`${t.note} `}<Text style={ui.muted}>{`(${t.optional})`}</Text></Text>
            <TextInput value={note} onChangeText={setNote} placeholder={t.notePh} placeholderTextColor={colors.textSecondary}
              maxLength={80} style={[ui.input, s.left]} accessibilityLabel={t.note} />
          </View>

          <ErrorText>{err}</ErrorText>
          <Button label={t.recordIt} busy={busy} onPress={() => void record()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  body: { padding: 18, gap: 16, paddingBottom: 40 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  seg: { flexDirection: "row", gap: 6, padding: 5, borderRadius: 16, backgroundColor: colors.border },
  segBtn: { flex: 1, minHeight: 56, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  segOn: { backgroundColor: colors.primary },
  segLbl: { fontSize: 16, fontWeight: "800", color: colors.text },
  segHint: { fontSize: 12, color: colors.textSecondary },
  segLblOn: { color: "#FFFFFF" },
  amountBox: { alignItems: "center", gap: 2 },
  // Numbers read left to right even in an Arabic screen
  amountInput: { fontSize: 40, fontWeight: "800", color: colors.text, textAlign: "center", writingDirection: "ltr", minWidth: 200, paddingVertical: 4 },
  people: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  field: { gap: 8 },
  left: { textAlign: startAlign },
});
