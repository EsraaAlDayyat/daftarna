// Phase 2 check screen: the same totals as the web's "ملخص الحساب", read live from Firestore.
// The full home screen comes in phase 3.
import type { Contact, Group } from "@daftarna/core/backend";
import { buildFriends, friendTotals } from "@daftarna/core/friends";
import type { Txn } from "@daftarna/core/ledger";
import { STRINGS } from "@daftarna/core/i18n";
import { jod } from "@daftarna/core/money";
import { displayPhone, type Phone } from "@daftarna/core/phone";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { NativeBackend } from "@/data/nativeBackend";
import { colors } from "@/theme";
import { Button, Card, styles as ui } from "./ui";

const t = STRINGS.jo;

export function Summary({ backend, me, name }: { backend: NativeBackend; me: Phone; name: string }) {
  const [txns, setTxns] = useState<Txn[] | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  useEffect(() => backend.watchTxns(setTxns), [backend]);
  useEffect(() => backend.watchContacts(setContacts), [backend]);
  useEffect(() => backend.watchGroups(setGroups), [backend]);
  // Same friends list and totals as the web's home (buildFriends drops moved name-only contacts)
  const totals = useMemo(
    () => (txns ? friendTotals(buildFriends(me, contacts, txns, groups)) : null),
    [txns, contacts, groups, me],
  );

  return (
    <SafeAreaView style={s.screen}>
      <View style={s.head}>
        <Text style={s.title}>{t.appName}</Text>
        <Text style={ui.muted}>{t.meNamed(name)} · <Text style={s.ltr}>{displayPhone(me)}</Text></Text>
      </View>

      {!totals ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <>
          <View style={s.row}>
            <View style={[s.tile, { backgroundColor: colors.owedToMeBg }]}>
              <Text style={ui.muted}>{t.owedToMe}</Text>
              <Text style={[s.amount, { color: colors.owedToMe }]}>{jod(totals.owedToMe)}</Text>
            </View>
            <View style={[s.tile, { backgroundColor: colors.iOweBg }]}>
              <Text style={ui.muted}>{t.iOwe}</Text>
              <Text style={[s.amount, { color: colors.iOwe }]}>{jod(totals.iOwe)}</Text>
            </View>
          </View>
          <Text style={[ui.muted, s.center]}>{t.netNote}</Text>
        </>
      )}

      <View style={s.fill} />
      <Card>
        <Button kind="link" label={t.signOut} onPress={() => void backend.signOut()} />
      </Card>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 16, backgroundColor: colors.background },
  head: { gap: 4 },
  title: { fontSize: 28, fontWeight: "700", color: colors.primary, textAlign: "left" },
  row: { flexDirection: "row", gap: 12 },
  tile: { flex: 1, padding: 16, gap: 6, borderRadius: 16 },
  amount: { fontSize: 22, fontWeight: "700", textAlign: "left" },
  center: { textAlign: "center" },
  fill: { flex: 1 },
  ltr: { writingDirection: "ltr" },
});
