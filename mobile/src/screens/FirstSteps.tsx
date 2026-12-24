// Home's first steps: add a friend, record a debt, make a group. Each ticks itself off from the real
// data, and only the next one has a button. Gone once all are done, or when hidden.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useApp } from "@/session/AppData";
import { colors } from "@/theme";
import { Button, Card, Icon, IconButton, more, styles as ui } from "./ui";

// On the phone, not in the account: showing the card again on a new phone is harmless
const KEY = "daftarna-first-steps-hidden-v1";

export function FirstSteps() {
  const { t, me, ready, friends, groups, txns } = useApp();
  // Nothing until storage answers, so the card never flashes for someone who closed it
  const [hidden, setHidden] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setHidden(v !== null), () => setHidden(false));
  }, []);

  const steps = [
    { title: t.welcomeS1, hint: t.startFriendHint, btn: t.addFriendBtn, done: friends.length > 0, go: () => router.push("/add-friend") },
    { title: t.welcomeS2, hint: t.startDebtHint, btn: t.newDebtBtn, done: txns.some((x) => x.createdBy === me), go: () => router.push("/debt") },
    { title: t.welcomeS3, hint: t.welcomeS3Hint, btn: t.newGroup, done: groups.length > 0, go: () => router.push("/new-group") },
  ];
  const next = steps.findIndex((x) => !x.done);
  if (!ready || hidden === undefined || next < 0) return null;
  // Closed before adding anyone: Home still needs a way in, since «إضافة عملية» waits for a first friend
  if (hidden) return friends.length ? null : <Button label={t.addFriendBtn} icon="user-plus" onPress={() => router.push("/add-friend")} />;

  function hide() {
    setHidden(true);
    AsyncStorage.setItem(KEY, "1").catch(() => { /* shows again next time; harmless */ });
  }

  return (
    <Card>
      <View style={more.between}>
        <Text style={[ui.name, ui.fill]}>{t.welcomeSub}</Text>
        <IconButton name="x" label={t.startHide} onPress={hide} />
      </View>
      {steps.map((x, i) => (
        <View key={x.title} style={s.step}>
          <View style={[s.num, x.done && s.numDone]} accessible={x.done} accessibilityLabel={x.done ? t.stepDone : undefined}>
            {x.done ? <Icon name="check" size={16} color="#FFFFFF" /> : <Text style={s.numText}>{i + 1}</Text>}
          </View>
          <View style={s.what}>
            <Text style={[ui.name, x.done && s.doneText]}>{x.title}</Text>
            {!x.done && <Text style={ui.muted}>{x.hint}</Text>}
            {i === next && <View style={s.btn}><Button label={x.btn} onPress={x.go} /></View>}
          </View>
        </View>
      ))}
      <Button kind="link" label={t.guideOpen} onPress={() => router.push("/guide")} />
    </Card>
  );
}

const s = StyleSheet.create({
  step: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.owedToMeBg },
  numDone: { backgroundColor: colors.primary },
  numText: { color: colors.primary, fontSize: 14, fontWeight: "800" },
  what: { flex: 1, gap: 2 },
  doneText: { color: colors.textSecondary },
  btn: { marginTop: 8 },
});
