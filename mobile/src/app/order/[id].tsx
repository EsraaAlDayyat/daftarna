// A group food order: next to each member, what they want (no prices). The bill comes after,
// from the button at the bottom, and its items are matched to these lines.
import type { Phone } from "@daftarna/core/phone";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, TextInput, View } from "react-native";

import { OrderName } from "@/screens/OrderName";
import { Avatar, Button, more, Row, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

export default function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, orders, groups, friends, me, myName } = useApp();
  const o = orders.find((x) => x.id === id);
  const g = groups.find((x) => x.id === o?.groupId);
  if (!o) return <Screen title={t.orders} onBack={() => router.back()}><Text style={ui.muted}>{t.badLinkHint}</Text></Screen>;

  const nameOf = (p: Phone) => (p === me ? t.meNamed(myName) : friends.find((f) => f.phone === p)?.name ?? g?.names[p] ?? p);
  const filled = o.parties.filter((p) => o.lines[p]?.trim()).length;
  const people = [me, ...o.parties.filter((p) => p !== me)].filter((p) => o.parties.includes(p));

  return (
    <Screen title={o.title} onBack={() => router.back()}
      foot={<Button label={filled ? t.uploadBill : t.orderEmpty} icon="file-text" disabled={!filled || o.status === "done"}
        onPress={() => router.push({ pathname: "/split", params: { orderId: o.id } })} />}>
      <OrderName orderId={o.id} value={o.title} label={t.orderName} hint={t.optional} placeholder={t.orderNamePh} />
      <Text style={more.note}>{t.orderHint}</Text>
      {people.map((p) => <OrderLine key={p} orderId={o.id} phone={p} name={nameOf(p)} value={o.lines[p] ?? ""} />)}
    </Screen>
  );
}

/** One person's line. Saves when the field loses focus, so a slow network doesn't eat letters. */
function OrderLine({ orderId, phone, name, value }: { orderId: string; phone: Phone; name: string; value: string }) {
  const { t, backend, toast } = useApp();
  // While typing, my text wins; otherwise show what's saved (someone else may have filled it in)
  const [draft, setDraft] = useState<string | null>(null);

  async function save() {
    if (draft === null) return;
    const v = draft.trim().slice(0, 200);
    setDraft(null);
    if (v === value.trim()) return;
    try { await backend.setOrderLine(orderId, phone, v); } catch { toast(t.tryAgain); }
  }

  return (
    <Row style={{ alignItems: "flex-start" }}>
      <Avatar name={name} id={phone} size={40} />
      <View style={more.grow}>
        <Text style={ui.name}>{name}</Text>
        <TextInput value={draft ?? value} onChangeText={setDraft} onBlur={() => void save()} onSubmitEditing={() => void save()}
          placeholder={t.orderPh} placeholderTextColor={colors.textSecondary} maxLength={200} accessibilityLabel={t.orderOf(name)}
          style={[ui.input, { fontSize: 16, minHeight: 46, textAlign: startAlign }]} />
      </View>
    </Row>
  );
}
