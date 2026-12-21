// Friends (docs/screens/Contacts.png): everyone with their balance, biggest open amount first.
import { friendTotals, openDebts, type Friend } from "@daftarna/core/friends";
import { reminderFor } from "@daftarna/core/messages";
import { jod } from "@daftarna/core/money";
import { isLocalId, waLink } from "@daftarna/core/phone";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ago } from "@/screens/format";
import { Avatar, Button, Chip, Icon, IconButton, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

type Filter = "all" | "in" | "out" | "even";

export default function Friends() {
  const { t, me, friends, ready } = useApp();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // The overall total, as on Home: what I'm owed, what I owe, and the net of the two
  const { owedToMe, iOwe } = friendTotals(friends);
  const net = owedToMe - iOwe;
  const netTone = net > 0 ? colors.owedToMe : net < 0 ? colors.iOwe : colors.textSecondary;
  const netText = net > 0 ? `${t.owedShort} ${jod(net)}` : net < 0 ? `${t.oweShort} ${jod(-net)}` : t.evenTag;

  const shown = useMemo(() => {
    const query = q.trim();
    const digits = query.replace(/\D/g, "");
    return friends
      .filter((f) => !query || f.name.includes(query) || (!!digits && f.phone.includes(digits)))
      .filter((f) => filter === "all" || (filter === "in" ? f.balance > 0 : filter === "out" ? f.balance < 0 : f.balance === 0))
      // Biggest open amount first; people who are even go last, by name
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance) || a.name.localeCompare(b.name, "ar"));
  }, [friends, q, filter]);

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: t.filterAll }, { id: "in", label: t.filterTheyOwe },
    { id: "out", label: t.filterIOwe }, { id: "even", label: t.filterEven },
  ];

  return (
    <SafeAreaView style={s.screen} edges={["top"]}>
      <FlatList
        data={shown}
        keyExtractor={(f) => f.phone}
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={s.top}>
            <View style={s.head}>
              <Text style={ui.h1}>{t.friendsTitle}</Text>
              <View style={s.addBtn}>
                <Button label={t.addFriendBtn} icon="user-plus" onPress={() => router.push("/add-friend")} />
              </View>
            </View>
            {friends.length > 0 && (
              <>
                <View style={s.totals} accessible
                  accessibilityLabel={`${t.owedToMe} ${jod(owedToMe)}. ${t.iOwe} ${jod(iOwe)}. ${t.netTitle}: ${net > 0 ? t.netMore(jod(net)) : net < 0 ? t.netLess(jod(-net)) : t.netZero}`}>
                  <View style={s.totalRow}>
                    <View style={s.total}>
                      <Text style={s.totalLbl} numberOfLines={1}>{t.owedToMe}</Text>
                      <Text style={[s.totalAmt, { color: colors.owedToMe }]} numberOfLines={1} adjustsFontSizeToFit>{jod(owedToMe)}</Text>
                    </View>
                    <View style={s.total}>
                      <Text style={s.totalLbl} numberOfLines={1}>{t.iOwe}</Text>
                      <Text style={[s.totalAmt, { color: colors.iOwe }]} numberOfLines={1} adjustsFontSizeToFit>{jod(iOwe)}</Text>
                    </View>
                  </View>
                  <View style={s.net}>
                    <Text style={s.netLbl} numberOfLines={1}>{t.netTitle}</Text>
                    <Text style={[s.netAmt, { color: netTone }]} numberOfLines={1}>{netText}</Text>
                  </View>
                </View>
                <View style={s.search}>
                  <Icon name="search" size={18} color={colors.textSecondary} />
                  <TextInput value={q} onChangeText={setQ} placeholder={t.searchFriends} placeholderTextColor={colors.textSecondary}
                    style={s.searchInput} accessibilityLabel={t.searchFriends} />
                </View>
                <View style={s.filters}>
                  {filters.map((x) => <Chip key={x.id} label={x.label} selected={filter === x.id} onPress={() => setFilter(x.id)} />)}
                </View>
                <Text style={ui.muted}>{t.sortedByOpen}</Text>
              </>
            )}
          </View>
        }
        ListEmptyComponent={ready ? (
          <View style={s.empty}>
            <Text style={ui.h2}>{friends.length ? t.noMatch(q) : t.noOneYet}</Text>
            {!friends.length && <Text style={ui.muted}>{t.noFriendsHint}</Text>}
          </View>
        ) : undefined}
        renderItem={({ item }) => <FriendRow f={item} me={me} />}
      />
    </SafeAreaView>
  );
}

function FriendRow({ f, me }: { f: Friend; me: string }) {
  const { t, myName, myCliq, registered, toast } = useApp();
  const open = openDebts(f, me);
  // Same gentle WhatsApp reminder as the Home card, for anyone who owes me and has a real number
  const canRemind = f.balance > 0 && !isLocalId(f.phone);
  async function remind() {
    try { await Linking.openURL(waLink(f.phone, reminderFor(f, me, myName, myCliq, registered(f.phone)))); }
    catch { toast(t.openApp); }
  }
  const sub = isLocalId(f.phone) ? t.nameOnly
    : open.length ? `${t.openCount(open.length)} · ${ago(open[0].txn.createdAt, t)}`
    : f.txns.length ? t.allPaid : t.nothingYet;
  const tone = f.balance > 0 ? colors.owedToMe : f.balance < 0 ? colors.iOwe : colors.textSecondary;
  // The reminder sits beside the row's button, not inside it: a button can't hold another one
  return (
    <View style={s.row}>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/friend/[phone]", params: { phone: f.phone } })}
        style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.85 }]}>
        <Avatar name={f.name} id={f.phone} />
        <View style={s.grow}>
          <Text style={ui.name} numberOfLines={1}>{f.name}</Text>
          <Text style={ui.muted} numberOfLines={1}>{sub}</Text>
        </View>
        <View style={s.end}>
          {/* Words with the colour, never colour alone */}
          <Text style={[s.side, { color: tone }]}>{f.balance > 0 ? t.owesMe(f.name) : f.balance < 0 ? t.iOweThem(f.name) : t.evenTag}</Text>
          {f.balance !== 0 && <Text style={[s.amt, { color: tone }]}>{jod(Math.abs(f.balance))}</Text>}
        </View>
      </Pressable>
      {canRemind && <View style={s.remind}><IconButton name="message-circle" label={t.remindName(f.name)} onPress={remind} /></View>}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: 18, gap: 10, paddingBottom: 32 },
  top: { gap: 12, marginBottom: 4 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  addBtn: { minWidth: 140 },
  search: {
    flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingHorizontal: 14,
    borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.text, textAlign: startAlign },
  totals: {
    gap: 6, padding: 12, borderRadius: 16,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  totalRow: { flexDirection: "row", gap: 10 },
  total: { flex: 1, gap: 2 },
  totalLbl: { fontSize: 17, lineHeight: 26, fontWeight: "700", color: colors.text, textAlign: startAlign },
  totalAmt: { fontSize: 24, lineHeight: 34, fontWeight: "800", textAlign: startAlign },
  net: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  netLbl: { fontSize: 13, color: colors.textSecondary, textAlign: startAlign },
  netAmt: { fontSize: 15, lineHeight: 22, fontWeight: "700" },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: {
    flexDirection: "row", alignItems: "center",
    borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 72 },
  remind: { marginHorizontal: 12 },
  grow: { flex: 1, gap: 2 },
  end: { alignItems: "flex-end", gap: 2, maxWidth: "45%" },
  side: { fontSize: 13, fontWeight: "600" },
  amt: { fontSize: 16, fontWeight: "800" },
  empty: { alignItems: "center", gap: 8, paddingVertical: 32 },
});
