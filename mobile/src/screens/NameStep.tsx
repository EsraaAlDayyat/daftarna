// First sign-in on any device: the name friends know you by (saved to users/ and phones/, like the web).
import { STRINGS } from "@daftarna/core/i18n";
import { useState } from "react";
import { StyleSheet, Text, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { NativeBackend } from "@/data/nativeBackend";
import { colors } from "@/theme";
import { Button, Card, ErrorText, styles as ui } from "./ui";

const t = STRINGS.jo;

export function NameStep({ backend }: { backend: NativeBackend }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    const n = name.trim();
    if (!n) return;
    setErr(""); setBusy(true);
    try { await backend.saveName(n); }
    catch { setErr(t.nameFailed); setBusy(false); }
  }

  return (
    <SafeAreaView style={s.screen}>
      <Text style={s.title}>{t.welcomeTitle}</Text>
      <Card>
        <Text style={ui.label}>{t.nameChip}</Text>
        <TextInput
          style={ui.input}
          value={name}
          onChangeText={setName}
          placeholder={t.namePh}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t.nameLabel}
          maxLength={40}
          autoFocus
          onSubmitEditing={save}
        />
        <ErrorText>{err}</ErrorText>
        <Button label={t.start} onPress={save} busy={busy} disabled={!name.trim()} />
      </Card>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 20, justifyContent: "center", backgroundColor: colors.background },
  title: { fontSize: 26, fontWeight: "700", color: colors.primary, textAlign: "center" },
});
