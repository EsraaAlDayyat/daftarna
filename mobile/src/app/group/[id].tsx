// A group (docs/screens: group sheet): my balance in it, members, invite link, open orders,
// latest activity, and the two ways in: add an operation or start a food order.
import { groupActivity, orderStatus } from "@daftarna/core/activity";
import { groupBalance } from "@daftarna/core/friends";
import { dayStamp } from "@daftarna/core/i18n";
import type { JoinRequest } from "@daftarna/core/backend";
import { requestsForGroup, webInviteLink } from "@daftarna/core/invite";
import { jod, type Fils } from "@daftarna/core/money";
import { displayPhone, type Phone } from "@daftarna/core/phone";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Share, StyleSheet, Text, View } from "react-native";

import { ago } from "@/screens/format";
import { Avatar, Button, Card, Icon, IconButton, more, Row, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export default function GroupPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, groups, friends, me, myName, orders, txns, joinRequests, backend, toast } = useApp();
  const [starting, setStarting] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);
  const g = groups.find((x) => x.id === id);

  if (!g) {
    return (
      <Screen title={t.badLink} onBack={() => router.back()}>
        <Text style={ui.muted}>{t.badLinkHint}</Text>
      </Screen>
    );
  }

  const net = groupBalance(g, friends, me);
  const others = g.members.filter((p) => p !== me);
  const alone = others.length === 0;
  const nameOf = (p: Phone) => friends.find((f) => f.phone === p)?.name ?? g.names[p] ?? p;
  const mineText = (v: Fils) => (v > 0 ? `${t.owedShort} ${jod(v)}` : v < 0 ? `${t.oweShort} ${jod(-v)}` : t.notForMe);

  const groupOrders = orders.filter((o) => o.groupId === g.id).sort((a, b) => b.createdAt - a.createdAt);
  const openOrders = groupOrders.filter((o) => o.status === "open");
  const splitOrders = groupOrders.flatMap((o) => {
    const st = orderStatus(o, txns, me);
    return o.status === "done" && st?.state === "split" ? [{ o, mine: st.mine }] : [];
  }).slice(0, 3);
  const activity = groupActivity(txns, g.id, me);
  const requests = requestsForGroup(joinRequests, g, me);

  async function invite() {
    if (!g) return;
    const text = t.inviteText(`${g.name} ${g.emoji}`, webInviteLink(g.id));
    try { await Share.share({ message: text, title: t.inviteSubject(g.name) }); } catch { toast(t.tryAgain); }
  }

  async function start(kind?: "outing") {
    if (!g) return;
    setStarting(true);
    try {
      const day = dayStamp(new Date());
      const o = await backend.createOrder(g, kind ? t.outingTitle(day) : t.orderTitle(day), kind);
      router.push({ pathname: kind ? "/outing/[id]" : "/order/[id]", params: { id: o.id } });
    } catch { toast(t.tryAgain); }
    finally { setStarting(false); }
  }

  async function answer(r: JoinRequest, yes: boolean) {
    setAnswering(r.id);
    try {
      if (yes) await backend.approveJoin(r); else await backend.removeJoinRequest(r);
      toast(yes ? t.addedToGroup(r.name) : t.declined(r.name));
    } catch { toast(t.tryAgain); }
    finally { setAnswering(null); }
  }

  function decline(r: JoinRequest) {
    Alert.alert(t.declineQ(r.name), "", [
      { text: t.no, style: "cancel" },
      { text: t.yesDecline, style: "destructive", onPress: () => void answer(r, false) },
    ]);
  }

  function removeMember(p: Phone) {
    const name = nameOf(p);
    Alert.alert(t.removeMemberQ(name), "", [
      { text: t.no, style: "cancel" },
      { text: t.yesRemove, style: "destructive", onPress: () => {
        backend.removeGroupMember(g!.id, p).then(() => toast(t.memberRemoved(name)), () => toast(t.tryAgain));
      } },
    ]);
  }

  function removeOrder(orderId: string, title: string) {
    Alert.alert(t.removeOrderQ(title), "", [
      { text: t.no, style: "cancel" },
      { text: t.yesDelete, style: "destructive", onPress: () => {
        backend.closeOrder(orderId).then(() => toast(t.orderRemoved), () => toast(t.tryAgain));
      } },
    ]);
  }

  function endGroup(how: "leave" | "delete") {
    const name = g!.name;
    Alert.alert(how === "delete" ? t.deleteGroupConfirm(name) : t.leaveGroupConfirm(name), "", [
      { text: t.no, style: "cancel" },
      { text: how === "delete" ? t.yesDelete : t.yesLeave, style: "destructive", onPress: async () => {
        try {
          if (how === "delete") await backend.deleteGroup(g!.id); else await backend.leaveGroup(g!.id);
          toast(how === "delete" ? t.groupDeleted : t.groupLeft);
          router.back();
        } catch { toast(t.tryAgain); }
      } },
    ]);
  }

  const foot = alone
    ? <Button label={t.addSomeoneFirst} icon="user-plus" onPress={() => router.push({ pathname: "/add-friend", params: { groupId: g.id } })} />
    : (
      <View style={more.footRow}>
        <View style={s.footMain}><Button label={t.addOperation} icon="plus" onPress={() => router.push({ pathname: "/operation", params: { groupId: g.id } })} /></View>
        <View style={more.grow}><Button kind="outline" label={t.newOrder} icon="shopping-cart" busy={starting} onPress={() => void start()} /></View>
      </View>
    );

  return (
    <Screen title={g.name} lead={g.emoji} onBack={() => router.back()} foot={foot}>
      <Text style={[ui.muted, { marginTop: -8 }]}>{t.people(g.members.length)}</Text>

      {net !== 0 && (
        <View style={[s.net, { backgroundColor: net > 0 ? colors.owedToMeBg : colors.iOweBg }]}>
          <Text style={[ui.label, { color: net > 0 ? colors.owedToMe : colors.iOwe }]}>{net > 0 ? t.groupOwesMe : t.iOweGroup}</Text>
          <Text style={net > 0 ? more.pos : more.neg}>{jod(Math.abs(net))}</Text>
        </View>
      )}

      {requests.length > 0 && <Text style={ui.h2}>{t.joinRequests}</Text>}
      {requests.map((r) => (
        <Card key={r.id}>
          <View style={s.asker}>
            <Avatar name={r.name} id={r.phone} size={40} />
            <View style={more.grow}>
              <Text style={ui.name} numberOfLines={1}>{r.name}</Text>
              <Text style={ui.muted}>{`\u2066${displayPhone(r.phone)}\u2069`}</Text>
            </View>
          </View>
          <View style={more.footRow}>
            <View style={ui.fill}><Button label={t.approve} icon="check" busy={answering === r.id} onPress={() => void answer(r, true)} /></View>
            <View style={ui.fill}><Button kind="outline" label={t.decline} disabled={answering === r.id} onPress={() => decline(r)} /></View>
          </View>
        </Card>
      ))}

      <View style={more.between}>
        <Text style={ui.h2}>{t.members}</Text>
        <View style={s.mini}>
          <IconButton name="user-plus" label={t.addToGroupTitle(g.name)} onPress={() => router.push({ pathname: "/add-friend", params: { groupId: g.id } })} />
          <IconButton name="share-2" label={t.inviteTitle} onPress={() => void invite()} />
        </View>
      </View>

      {alone && (
        <Card>
          <Text style={ui.name}>{t.inviteTitle}</Text>
          <Text style={ui.muted}>{t.inviteVia}</Text>
          <Button label={t.share} icon="share-2" onPress={() => void invite()} />
        </Card>
      )}

      <Row>
        <Avatar name={myName} id={me} size={40} />
        <View style={more.grow}><Text style={ui.name}>{t.meNamed(myName)}</Text></View>
      </Row>
      {others.map((p) => {
        const name = nameOf(p);
        const bal = groupBalance(g, friends, me, p);
        return (
          <Row key={p} label={name} onPress={() => router.push({ pathname: "/friend/[phone]", params: { phone: p } })}
            end={g.createdBy === me ? <IconButton name="user-minus" label={t.removeMemberQ(name)} onPress={() => removeMember(p)} /> : undefined}>
            <Avatar name={name} id={p} size={40} />
            <View style={more.grow}><Text style={ui.name} numberOfLines={1}>{name}</Text></View>
            <Text style={bal > 0 ? more.pos : bal < 0 ? more.neg : more.zero}>
              {bal === 0 ? t.settled : `${bal > 0 ? t.owedShort : t.oweShort} ${jod(Math.abs(bal))}`}
            </Text>
          </Row>
        );
      })}

      {(openOrders.length > 0 || splitOrders.length > 0) && (
        <>
          <Text style={ui.h2}>{t.orders}</Text>
          {openOrders.map((o) => {
            const outing = o.kind === "outing";
            const filled = o.parties.filter((p) => o.lines[p]?.trim()).length;
            return (
              <Row key={o.id} label={o.title} onPress={() => router.push({ pathname: outing ? "/outing/[id]" : "/order/[id]", params: { id: o.id } })}
                end={<IconButton name="trash-2" label={t.removeOrderQ(o.title)} onPress={() => removeOrder(o.id, o.title)} />}>
                <View style={more.emojiBox}><Icon name={outing ? "map" : "shopping-cart"} color={colors.primary} /></View>
                <View style={more.grow}>
                  <Text style={ui.name} numberOfLines={1}>{o.title}</Text>
                  <Text style={[ui.muted, { color: "#8A5A00" }]}>{outing ? t.outingWaiting : t.orderWaiting}</Text>
                  <Text style={ui.muted}>{(outing ? t.outingFilled : t.orderFilled)(filled, o.parties.length)}</Text>
                </View>
              </Row>
            );
          })}
          {splitOrders.map(({ o, mine }) => (
            <Row key={o.id}>
              <View style={more.emojiBox}><Icon name="check" color={colors.primary} /></View>
              <View style={more.grow}>
                <Text style={ui.name} numberOfLines={1}>{o.title}</Text>
                <Text style={ui.muted}>{`${t.orderSplit} · ${mineText(mine)}`}</Text>
              </View>
            </Row>
          ))}
        </>
      )}

      <Text style={ui.h2}>{t.activityTitle}</Text>
      {!activity.length ? <Text style={ui.muted}>{t.activityEmpty}</Text> : activity.map((a) => (
        <Row key={a.key} style={a.struck && { opacity: 0.55 }}>
          <View style={more.grow}>
            <Text style={[ui.name, a.struck && { textDecorationLine: "line-through" }]} numberOfLines={2}>
              {a.type === "payment" ? `${t.chipPayment}: ${a.note.replace(/^سداد: /, "") || t.debtWord}` : a.note || t.debtWord}
            </Text>
            <Text style={ui.muted}>{`${ago(a.at, t)} · ${a.byMe ? t.activityByMe : t.activityBy(a.byName)}${a.struck ? ` · ${t.struckTag}` : ""}`}</Text>
          </View>
          <Text style={a.mine > 0 ? more.pos : a.mine < 0 ? more.neg : more.zero}>{mineText(a.mine)}</Text>
        </Row>
      ))}

      <View style={s.end}>
        {(g.createdBy === me || alone) && <Button kind="danger" label={t.deleteGroup} onPress={() => endGroup("delete")} />}
        {!alone && <Button kind="danger" label={t.leaveGroup} onPress={() => endGroup("leave")} />}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  net: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderRadius: 14 },
  mini: { flexDirection: "row", gap: 8 },
  asker: { flexDirection: "row", alignItems: "center", gap: 12 },
  footMain: { flex: 1.3 },
  end: { flexDirection: "row", justifyContent: "center", gap: 24, marginTop: 8 },
});
