// New group: a name and an icon. Then the group page opens with the invite link ready to share.
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button, Chip, ErrorText, Field, more, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";

const GROUP_EMOJIS = ["🍕", "💼", "🏠", "☕", "✈️", "⚽", "🎓", "🎉"];

export default function NewGroup() {
  const { t, backend, toast } = useApp();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(GROUP_EMOJIS[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function create() {
    if (!name.trim()) { setErr(t.groupNameMissing); return; }
    setBusy(true); setErr("");
    try {
      const g = await backend.createGroup(name.trim(), emoji);
      toast(`${t.groupCreated(g.name)} ${g.emoji}`);
      router.replace({ pathname: "/group/[id]", params: { id: g.id } });
    } catch {
      setErr(t.tryAgain);
      setBusy(false);
    }
  }

  return (
    <Screen title={t.newGroup} close onBack={() => router.back()}
      foot={<Button label={busy ? t.wait : t.createGroup} busy={busy} onPress={() => void create()} />}>
      <Field label={t.groupName} value={name} onChangeText={setName} placeholder={t.groupNamePh} maxLength={40} autoFocus />
      <View style={{ gap: 8 }}>
        <Text style={ui.label}>{t.pickIcon}</Text>
        <View style={more.wrap} accessibilityRole="radiogroup">
          {GROUP_EMOJIS.map((x) => <Chip key={x} label={x} selected={emoji === x} onPress={() => setEmoji(x)} />)}
        </View>
      </View>
      <ErrorText>{err}</ErrorText>
      <Text style={more.note}>{t.newGroupNote}</Text>
    </Screen>
  );
}
