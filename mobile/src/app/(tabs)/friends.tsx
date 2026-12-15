// Friends (docs/screens/Contacts.png): everyone with their balance, biggest open amount first.
import { openDebts, type Friend } from "@daftarna/core/friends";
import { jod } from "@daftarna/core/money";
import { isLocalId } from "@daftarna/core/phone";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ago } from "@/screens/format";
import { Avatar, Button, Chip, Icon, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

type Filter = "all" | "in" | "out" | "even";

export default function Friends() {
  const { t, me, friends, ready } = useApp();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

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
  const { t } = useApp();
  const open = openDebts(f, me);
  const sub = isLocalId(f.phone) ? t.nameOnly
    : open.length ? `${t.openCount(open.length)} · ${ago(open[0].txn.createdAt, t)}`
    : f.txns.length ? t.allPaid : t.nothingYet;
  const tone = f.balance > 0 ? colors.owedToMe : f.balance < 0 ? colors.iOwe : colors.textSecondary;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/friend/[phone]", params: { phone: f.phone } })}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.85 }]}>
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
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 72,
    borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  grow: { flex: 1, gap: 2 },
  end: { alignItems: "flex-end", gap: 2, maxWidth: "45%" },
  side: { fontSize: 13, fontWeight: "600" },
  amt: { fontSize: 16, fontWeight: "800" },
  empty: { alignItems: "center", gap: 8, paddingVertical: 32 },
});
