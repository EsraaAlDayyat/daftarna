// Home (docs/screens/Main.png): net balance, the two one-tap debt buttons, a gentle reminder, my groups.
import { groupActivity } from "@daftarna/core/activity";
import { friendTotals, oldestOwedToMe } from "@daftarna/core/friends";
import { reminderFor } from "@daftarna/core/messages";
import { jod } from "@daftarna/core/money";
import { waLink } from "@daftarna/core/phone";
import { router } from "expo-router";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ago } from "@/screens/format";
import { Avatar, Button, Card, Icon, IconButton, more, Row, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { useGuideWatched } from "@/session/guideWatched";
import { colors, startAlign } from "@/theme";

export default function Home() {
  const { t, me, myName, myCliq, friends, groups, ready, toast, backend, txns, registered } = useApp();
  // Everything lately, inside groups or not: operations added from home have no group page to show them
  const activity = groupActivity(txns, undefined, me);
  const mineText = (v: number) => (v > 0 ? `${t.owedShort} ${jod(v)}` : v < 0 ? `${t.oweShort} ${jod(-v)}` : t.notForMe);
  const watched = useGuideWatched();
  const { owedToMe, iOwe } = friendTotals(friends);
  const net = owedToMe - iOwe;
  const netText = net > 0 ? `${t.owedShort} ${jod(net)}` : net < 0 ? `${t.oweShort} ${jod(-net)}` : t.evenTag;
  const late = oldestOwedToMe(friends, me);
  const first = myName.trim().split(/\s+/)[0];

  async function remind() {
    if (!late) return;
    try { await Linking.openURL(waLink(late.friend.phone, reminderFor(late.friend, me, myName, myCliq, registered(late.friend.phone)))); }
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

        {/* The two sides come first and big; the net of them is one small line under (Esraa, 2026-12-21) */}
        <View style={s.hero} accessible accessibilityLabel={`${t.owedToMe} ${jod(owedToMe)}. ${t.iOwe} ${jod(iOwe)}. ${t.netTitle}: ${net > 0 ? t.netMore(jod(net)) : net < 0 ? t.netLess(jod(-net)) : t.netZero}`}>
          {!ready ? <ActivityIndicator color="#FFFFFF" /> : (
            <>
              <View style={s.heroRow}>
                <View style={s.heroCell}>
                  <Text style={s.heroCellLbl} numberOfLines={1}>{t.owedToMe}</Text>
                  <Text style={s.heroCellAmt} numberOfLines={1} adjustsFontSizeToFit>{jod(owedToMe)}</Text>
                </View>
                <View style={s.heroCell}>
                  <Text style={s.heroCellLbl} numberOfLines={1}>{t.iOwe}</Text>
                  <Text style={s.heroCellAmt} numberOfLines={1} adjustsFontSizeToFit>{jod(iOwe)}</Text>
                </View>
              </View>
              <View style={s.heroNet}>
                <Text style={s.heroLbl}>{t.netTitle}</Text>
                <Text style={s.heroAmt}>{netText}</Text>
              </View>
              <Text style={s.heroNote}>{t.netNote}</Text>
            </>
          )}
        </View>

        {!watched && (
          <Row label={`${t.guideWatch}، ${t.guideWatchHint}`} onPress={() => router.push("/guide")}>
            <Icon name="play-circle" color={colors.primary} />
            <Text style={[ui.name, ui.fill]}>{t.guideWatch}</Text>
            <Text style={ui.muted}>{t.guideWatchHint}</Text>
          </Row>
        )}

        {/* One way in for everything: a debt, a gift, a shared cost or a bill, with any friends */}
        {friends.length > 0 && <Button label={t.addOperation} icon="plus" onPress={() => router.push("/operation")} />}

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

        {activity.length > 0 && (
          <View style={s.section}>
            <Text style={ui.h2}>{t.activityTitle}</Text>
            {activity.map((a) => {
              const g = a.groupId ? groups.find((x) => x.id === a.groupId) : undefined;
              return (
                <Row key={a.key} style={a.struck && { opacity: 0.55 }}>
                  <View style={more.grow}>
                    <Text style={[ui.name, a.struck && { textDecorationLine: "line-through" }]} numberOfLines={2}>
                      {a.type === "payment" ? `${t.chipPayment}: ${a.note.replace(/^سداد: /, "") || t.debtWord}` : a.note || t.debtWord}
                    </Text>
                    <Text style={ui.muted} numberOfLines={1}>
                      {`${ago(a.at, t)} · ${a.byMe ? t.activityByMe : t.activityBy(a.byName)}${g ? ` · ${g.emoji} ${g.name}` : ""}${a.struck ? ` · ${t.struckTag}` : ""}`}
                    </Text>
                  </View>
                  <Text style={a.mine > 0 ? more.pos : a.mine < 0 ? more.neg : more.zero}>{mineText(a.mine)}</Text>
                </Row>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: 18, gap: 16, paddingBottom: 32 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  grow: { flex: 1, gap: 2 },
  hero: { backgroundColor: colors.primary, borderRadius: 20, padding: 12, gap: 6 },
  heroRow: { flexDirection: "row", gap: 10 },
  heroCell: { flex: 1, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  heroCellLbl: { color: "#FFFFFF", fontSize: 17, lineHeight: 26, fontWeight: "700", textAlign: startAlign },
  heroCellAmt: { color: "#FFFFFF", fontSize: 24, lineHeight: 34, fontWeight: "800", textAlign: startAlign },
  heroNet: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 4 },
  heroLbl: { color: "#FFFFFF", opacity: 0.9, fontSize: 13, textAlign: startAlign },
  heroAmt: { color: "#FFFFFF", fontSize: 15, lineHeight: 22, fontWeight: "700" },
  heroNote: { color: "#FFFFFF", opacity: 0.9, fontSize: 12, textAlign: startAlign, paddingHorizontal: 4 },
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
