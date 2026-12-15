// "Tell them" row after a bill or an outing: WhatsApp, and a text message for people without the app.
import { smsLink, waLink, type Phone } from "@daftarna/core/phone";
import type { ReactNode } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { more, Row, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export function SendRow({ phone, name, sub, message, end, sms = true }: {
  phone: Phone; name: string; sub: string; message: string; end?: ReactNode; sms?: boolean;
}) {
  const { t, toast } = useApp();
  const open = (url: string) => Linking.openURL(url).catch(() => toast(t.openApp));
  return (
    <Row>
      <View style={more.grow}>
        <Text style={ui.name} numberOfLines={1}>{name}</Text>
        <Text style={ui.muted}>{sub}</Text>
      </View>
      {end}
      <View style={s.pair}>
        <Pressable accessibilityRole="link" accessibilityLabel={t.waTo(name)} onPress={() => open(waLink(phone, message))} style={[s.btn, s.wa]}>
          <Text style={s.waText}>{t.whatsapp}</Text>
        </Pressable>
        {sms && (
          <Pressable accessibilityRole="link" accessibilityLabel={t.smsTo(name)} onPress={() => open(smsLink(phone, message))} style={s.btn}>
            <Text style={s.smsText}>{t.viaSms}</Text>
          </Pressable>
        )}
      </View>
    </Row>
  );
}

const s = StyleSheet.create({
  pair: { gap: 6 },
  btn: { minHeight: 40, paddingHorizontal: 12, borderRadius: 10, justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  wa: { backgroundColor: "#1F9D55", borderColor: "#1F9D55" },
  waText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  smsText: { color: colors.text, fontWeight: "700", fontSize: 14 },
});
