// Groups tab: every group I'm in, my balance inside each, and a new-group button.
import { groupBalance } from "@daftarna/core/friends";
import type { JoinRequest } from "@daftarna/core/backend";
import { myJoinRequests, requestsForGroup } from "@daftarna/core/invite";
import { jod } from "@daftarna/core/money";
import { router } from "expo-router";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card, IconButton, more, Row, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export default function Groups() {
  const { t, me, groups, friends, orders, joinRequests, backend, toast } = useApp();
  const list = [...groups].sort((a, b) => b.createdAt - a.createdAt);
  const waiting = myJoinRequests(joinRequests, groups, me);

  function cancel(r: JoinRequest) {
    Alert.alert(t.joinCancelQ(r.groupName), "", [
      { text: t.no, style: "cancel" },
      { text: t.joinCancel, style: "destructive", onPress: () => {
        backend.removeJoinRequest(r).then(() => toast(t.joinCancelled), () => toast(t.tryAgain));
      } },
    ]);
  }

  return (
    <SafeAreaView style={s.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={s.body}>
        <View style={more.between}>
          <Text style={ui.h1}>{t.groupsTab}</Text>
          <View style={s.newBtn}>
            <Button label={t.newGroup} icon="plus" onPress={() => router.push("/new-group")} />
          </View>
        </View>

        {list.length === 0 && waiting.length === 0 && (
          <Card>
            <Text style={ui.h2}>{t.noGroupsTitle}</Text>
            <Text style={ui.muted}>{t.noGroupsLine}</Text>
          </Card>
        )}

        {list.map((g) => {
          const b = groupBalance(g, friends, me);
          const asks = requestsForGroup(joinRequests, g, me).length;
          const open = orders.filter((o) => o.groupId === g.id && o.status === "open").length;
          return (
            <Row key={g.id} label={g.name} onPress={() => router.push({ pathname: "/group/[id]", params: { id: g.id } })}>
              <View style={more.emojiBox}><Text style={more.emoji}>{g.emoji}</Text></View>
              <View style={more.grow}>
                <Text style={ui.name} numberOfLines={1}>{g.name}</Text>
                <Text style={ui.muted}>{open ? `${t.people(g.members.length)} · ${t.orderWaiting}` : t.people(g.members.length)}</Text>
                {asks > 0 && <Text style={[ui.label, { color: colors.primary }]}>{t.joinRequestsN(asks)}</Text>}
              </View>
              {b === 0 ? <Text style={more.zero}>{t.groupEven}</Text> : (
                <Text style={b > 0 ? more.pos : more.neg}>{`${b > 0 ? t.owedShort : t.oweShort} ${jod(Math.abs(b))}`}</Text>
              )}
            </Row>
          );
        })}

        {waiting.map((r) => (
          <Row key={r.id} end={<IconButton name="x" label={t.joinCancelQ(r.groupName)} onPress={() => cancel(r)} />}>
            <View style={more.emojiBox}><Text style={more.emoji}>{r.groupEmoji}</Text></View>
            <View style={more.grow}>
              <Text style={ui.name} numberOfLines={1}>{r.groupName}</Text>
              <Text style={ui.muted}>{t.joinWaiting}</Text>
            </View>
          </Row>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: 18, gap: 12, paddingBottom: 32 },
  newBtn: { minWidth: 150 },
});
