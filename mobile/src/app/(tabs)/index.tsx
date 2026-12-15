// Home (docs/screens/Main.png): net balance, the two one-tap debt buttons, a gentle reminder, my groups.
import { friendTotals, groupBalance, oldestOwedToMe } from "@daftarna/core/friends";
import { waReminder } from "@daftarna/core/messages";
import { jod } from "@daftarna/core/money";
import { waLink } from "@daftarna/core/phone";
import { router } from "expo-router";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ago } from "@/screens/format";
import { Avatar, Button, Card, Icon, IconButton, styles as ui, type IconName } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

export default function Home() {
  const { t, me, myName, myCliq, friends, groups, ready, toast, backend } = useApp();
  const { owedToMe, iOwe } = friendTotals(friends);
  const net = owedToMe - iOwe;
  const late = oldestOwedToMe(friends, me);
  const first = myName.trim().split(/\s+/)[0];

  async function remind() {
    if (!late) return;
    try { await Linking.openURL(waLink(late.friend.phone, waReminder(late.friend.name, late.friend.balance, "jo", myCliq))); }
    catch { toast(t.openApp); }
  }

  return (
    <SafeAreaView style={s.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.head}>
          <Text style={ui.h1} numberOfLines={1}>{t.hi(first)}</Text>
          <IconButton name="settings" label={t.settings} onPress={() => router.push("/settings")} />
        </View>

        {backend.mode === "demo" && <Text style={s.demo}>{t.demoBanner}</Text>}

        {/* Net across everyone, then the two sides it comes from */}
        <View style={s.hero} accessible accessibilityLabel={`${t.netTitle}: ${net > 0 ? t.netMore(jod(net)) : net < 0 ? t.netLess(jod(-net)) : t.netZero} ${t.owedToMe} ${jod(owedToMe)}. ${t.iOwe} ${jod(iOwe)}.`}>
          <Text style={s.heroLbl}>{t.netTitle}</Text>
          {!ready ? <ActivityIndicator color="#FFFFFF" /> : (
            <>
              <Text style={s.heroAmt}>{jod(Math.abs(net))}</Text>
              <Text style={s.heroSub}>{net > 0 ? t.netMore(jod(net)) : net < 0 ? t.netLess(jod(-net)) : t.netZero}</Text>
            </>
          )}
          <View style={s.heroRow}>
            <View style={s.heroCell}>
              <Text style={s.heroCellLbl}>{t.owedToMe}</Text>
              <Text style={s.heroCellAmt}>{jod(owedToMe)}</Text>
            </View>
            <View style={s.heroCell}>
              <Text style={s.heroCellLbl}>{t.iOwe}</Text>
              <Text style={s.heroCellAmt}>{jod(iOwe)}</Text>
            </View>
          </View>
          <Text style={s.heroNote}>{t.netNote}</Text>
        </View>

        {/* One tap to a new debt, already on the right side */}
        <View style={s.quickRow}>
          <QuickButton icon="arrow-down-left" tone="in" label={t.theyOweMeTab} hint={t.theyOweMeHint}
            onPress={() => router.push({ pathname: "/debt", params: { side: "in" } })} />
          <QuickButton icon="arrow-up-right" tone="out" label={t.iOweThemTab} hint={t.iOweThemHint}
            onPress={() => router.push({ pathname: "/debt", params: { side: "out" } })} />
        </View>
        {/* A gift or a shared cost with any friends, outside every group */}
        {friends.length > 0 && <Button kind="outline" label={t.addOperation} icon="plus" onPress={() => router.push("/operation")} />}

        {late && (
          <View style={s.remind}>
            <Avatar name={late.friend.name} id={late.friend.phone} size={44} />
            <View style={s.grow}>
              <Text style={ui.name} numberOfLines={1}>{`${t.owesMe(late.friend.name)} ${jod(late.friend.balance)}`}</Text>
              <Text style={ui.muted} numberOfLines={1}>{`${late.txn.note || t.debtWord} · ${ago(late.txn.createdAt, t)}`}</Text>
            </View>
            <Pressable accessibilityRole="link" onPress={remind} style={({ pressed }) => [s.remindBtn, pressed && { opacity: 0.85 }]}>
              <Text style={s.remindBtnText}>{t.remindWa}</Text>
            </Pressable>
          </View>
        )}

        {ready && friends.length === 0 && (
          <Card>
            <Text style={ui.h2}>{t.noOneYet}</Text>
            <Text style={ui.muted}>{t.noFriendsHint}</Text>
            <Button label={t.addFriendBtn} icon="user-plus" onPress={() => router.push("/add-friend")} />
          </Card>
        )}

        {groups.length > 0 && (
          <View style={s.section}>
            <Text style={ui.h2}>{t.tabGroups}</Text>
            {groups.map((g) => {
              const b = groupBalance(g, friends, me);
              return (
                <Pressable key={g.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/group/[id]", params: { id: g.id } })} style={s.row}>
                  <View style={s.gIcon}><Text style={s.gEmoji}>{g.emoji}</Text></View>
                  <View style={s.grow}>
                    <Text style={ui.name} numberOfLines={1}>{g.name}</Text>
                    <Text style={ui.muted}>{t.people(g.members.length)}</Text>
                  </View>
                  <View style={s.end}>
                    <Text style={ui.muted}>{t.inThisGroup}</Text>
                    {b === 0 ? <Text style={s.even}>{t.groupEven}</Text> : (
                      <Text style={[s.bal, { color: b > 0 ? colors.owedToMe : colors.iOwe }]}>
                        {`${b > 0 ? t.owedShort : t.oweShort} ${jod(Math.abs(b))}`}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function QuickButton({ icon, tone, label, hint, onPress }: { icon: IconName; tone: "in" | "out"; label: string; hint: string; onPress: () => void }) {
  const fg = tone === "in" ? colors.owedToMe : colors.iOwe;
  const bg = tone === "in" ? colors.owedToMeBg : colors.iOweBg;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}، ${hint}`} onPress={onPress}
      style={({ pressed }) => [s.quick, pressed && { opacity: 0.85 }]}>
      <View style={[s.quickIc, { backgroundColor: bg }]}><Icon name={icon} color={fg} /></View>
      <View style={s.grow}>
        <Text style={ui.name}>{label}</Text>
        <Text style={ui.muted}>{hint}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: 18, gap: 16, paddingBottom: 32 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  grow: { flex: 1, gap: 2 },
  hero: { backgroundColor: colors.primary, borderRadius: 24, padding: 20, gap: 6 },
  heroLbl: { color: "#FFFFFF", opacity: 0.9, fontSize: 15, textAlign: startAlign },
  heroAmt: { color: "#FFFFFF", fontSize: 36, lineHeight: 48, fontWeight: "800", textAlign: startAlign },
  heroSub: { color: "#FFFFFF", opacity: 0.9, fontSize: 14, textAlign: startAlign },
  heroRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  heroCell: { flex: 1, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 14, padding: 12, gap: 2 },
  heroCellLbl: { color: "#FFFFFF", opacity: 0.9, fontSize: 13, textAlign: startAlign },
  heroCellAmt: { color: "#FFFFFF", fontSize: 18, lineHeight: 28, fontWeight: "800", textAlign: startAlign },
  heroNote: { color: "#FFFFFF", opacity: 0.8, fontSize: 12, textAlign: startAlign, marginTop: 4 },
  quickRow: { flexDirection: "row", gap: 12 },
  quick: {
    flex: 1, minHeight: 72, flexDirection: "row", alignItems: "center", gap: 10, padding: 14,
    borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  quickIc: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  remind: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18,
    backgroundColor: "#FFF4E3", borderWidth: 1, borderColor: "#F3E2C4",
  },
  remindBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.text, justifyContent: "center" },
  remindBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  section: { gap: 10 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 72,
    borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  gIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.owedToMeBg, alignItems: "center", justifyContent: "center" },
  gEmoji: { fontSize: 22 },
  end: { alignItems: "flex-end", gap: 2 },
  bal: { fontSize: 15, fontWeight: "800" },
  even: { fontSize: 15, fontWeight: "700", color: colors.textSecondary },
  demo: {
    fontSize: 13, color: colors.text, backgroundColor: "#FFF4E3", padding: 10, borderRadius: 12,
    overflow: "hidden", textAlign: startAlign,
  },
});
