// «كيف أستخدم دفترنا؟»: the list of topics. Each opens its own short page.
import { router } from "expo-router";
import { Text, View } from "react-native";

import { GUIDE_TOPICS } from "@/screens/Guide";
import { Icon, more, Row, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export default function GuideList() {
  const { t } = useApp();
  return (
    <Screen title={t.guideOpen} close onBack={() => router.back()}>
      <Text style={ui.muted}>{t.guidePick}</Text>
      {GUIDE_TOPICS.map(({ id, icon }) => (
        <Row key={id} label={t.guidePages[id].title} onPress={() => router.push({ pathname: "/guide/[topic]", params: { topic: id } })}>
          <View style={more.emojiBox}><Icon name={icon} color={colors.primary} /></View>
          <Text style={[ui.name, ui.fill]}>{t.guidePages[id].title}</Text>
          <Icon name="chevron-left" color={colors.textSecondary} />
        </Row>
      ))}
    </Screen>
  );
}
