// Add a friend by name and number (the number is optional: a name alone stays on my side only).
// Opened from a group, it adds the person to the group too (and then the number is required).
// Picking from the phone's contacts comes in phase 5.
import { normalizeCliq } from "@daftarna/core/cliq";
import { isLocalId, newLocalId, normalizePhone } from "@daftarna/core/phone";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Chip, ErrorText, IconButton, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

export default function AddFriend() {
  // Opened from the new-debt form: go back to it with this person chosen
  const { side, groupId } = useLocalSearchParams<{ side?: string; groupId?: string }>();
  const { t, me, contacts, backend, toast, groups, friends } = useApp();
  const group = groups.find((g) => g.id === groupId);
  // Friends with a number who aren't in the group yet: one tap adds them
  const pickable = group ? friends.filter((f) => !isLocalId(f.phone) && !group.members.includes(f.phone)).slice(0, 12) : [];

  async function addExisting(p: string, n: string) {
    if (!group) return;
    setBusy(true);
    try {
      await backend.addGroupMember(group.id, { phone: p, name: n });
      toast(t.addedToGroup(n));
      router.back();
    } catch { setErr(t.tryAgain); setBusy(false); }
  }
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [cliq, setCliq] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    const n = name.trim();
    if (!n) { setErr(t.nameMissing); return; }
    const nameOnly = !phone.trim() && !group;
    const p = nameOnly ? newLocalId() : normalizePhone(phone);
    if (!p) { setErr(t.badPhone); return; }
    if (p === me) { setErr(t.thatsYou); return; }
    const alias = cliq.trim() ? normalizeCliq(cliq) : undefined;
    if (alias === null) { setErr(t.badCliq); return; }
    setErr(""); setBusy(true);
    try {
      await backend.saveContact({ phone: p, name: n, ...(alias ? { cliq: alias } : {}) });
      if (group) {
        await backend.addGroupMember(group.id, { phone: p, name: n });
        toast(t.addedToGroup(n));
        router.back();
        return;
      }
      const u = nameOnly ? null : await backend.lookupUser(p).catch(() => null);
      const existed = contacts.some((c) => c.phone === p);
      toast(existed ? t.nameUpdated : u ? t.addedHasApp(n) : t.added(n));
      if (side) router.dismissTo({ pathname: "/debt", params: { phone: p, side } });
      else router.replace({ pathname: "/friend/[phone]", params: { phone: p } });
    } catch {
      setErr(t.tryAgain);
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={s.head}>
            <Text style={[ui.h1, s.fill]} numberOfLines={1}>{group ? t.addToGroupTitle(group.name) : t.newFriend}</Text>
            <IconButton name="x" label={t.close} onPress={() => router.back()} />
          </View>

          {pickable.length > 0 && (
            <View style={s.field}>
              <Text style={ui.label}>{t.pickFriends}</Text>
              <View style={s.chips}>
                {pickable.map((f) => <Chip key={f.phone} label={f.name} onPress={() => void addExisting(f.phone, f.name)} />)}
              </View>
            </View>
          )}

          <View style={s.field}>
            <Text style={ui.label}>{t.name}</Text>
            <TextInput value={name} onChangeText={setName} placeholder={t.namePhFriend} placeholderTextColor={colors.textSecondary}
              autoFocus maxLength={40} style={[ui.input, s.start]} accessibilityLabel={t.name} />
          </View>

          <View style={s.field}>
            <View style={s.labelRow}>
              <Text style={ui.label}>{t.phone}</Text>
              {!group && <Text style={ui.muted}>{t.optional}</Text>}
            </View>
            <TextInput value={phone} onChangeText={setPhone} placeholder="079 123 4567" placeholderTextColor={colors.textSecondary}
              keyboardType="phone-pad" textContentType="telephoneNumber" style={[ui.input, s.ltr]} accessibilityLabel={t.phone} />
          </View>

          {!group && <View style={s.field}>
            <Text style={ui.label}>{t.cliqOptional}</Text>
            <TextInput value={cliq} onChangeText={setCliq} placeholder={t.cliqPh} placeholderTextColor={colors.textSecondary}
              autoCapitalize="characters" maxLength={20} style={[ui.input, s.ltr]} accessibilityLabel={t.cliqOptional} />
          </View>}

          <ErrorText>{err}</ErrorText>
          <Button label={t.save} busy={busy} onPress={() => void save()} />
          <Text style={ui.muted}>{t.addFriendNote}</Text>
          {!group && <Text style={ui.muted}>{t.nameOnlyNote}</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  body: { padding: 18, gap: 16, paddingBottom: 40 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  field: { gap: 8 },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  start: { textAlign: startAlign },
  // Numbers and CliQ names are Latin: keep them left to right
  ltr: { writingDirection: "ltr", textAlign: startAlign },
});
