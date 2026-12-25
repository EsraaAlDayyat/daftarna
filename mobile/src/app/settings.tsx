// Settings for now: who I am, and signing out. The rest of the web's settings come with phase 5.
import { displayPhone, ltrIsolate } from "@daftarna/core/phone";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Avatar, Button, Card, Icon, IconButton, more, Row, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export default function Settings() {
  const { t, me, myName, backend } = useApp();
  return (
    <SafeAreaView style={s.screen}>
      <View style={s.body}>
        <View style={s.head}>
          <Text style={ui.h1}>{t.settings}</Text>
          <IconButton name="x" label={t.close} onPress={() => router.back()} />
        </View>
        <Card style={s.me}>
          <Avatar name={myName} id={me} size={52} />
          <View style={s.grow}>
            <Text style={ui.name}>{myName}</Text>
            <Text style={ui.muted}>{ltrIsolate(displayPhone(me))}</Text>
          </View>
        </Card>
        <Row label={t.guideOpen} onPress={() => router.push("/guide")}>
          <View style={more.emojiBox}><Icon name="play-circle" color={colors.primary} /></View>
          <View style={more.grow}>
            <Text style={ui.name}>{t.guideOpen}</Text>
            <Text style={ui.muted}>{t.guideWatchHint}</Text>
          </View>
        </Row>
        <Card>
          <Text style={ui.label}>{t.privacy}</Text>
          <Text style={ui.muted}>{t.privacyText}</Text>
        </Card>
        <Button kind="outline" label={t.signOut} onPress={() => void backend.signOut()} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: 18, gap: 16 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  me: { flexDirection: "row", alignItems: "center" },
  grow: { flex: 1, gap: 2 },
});
