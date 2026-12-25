// The guide's topics (app/guide). People open it when they need it, from the video, or from an empty
// screen; it never opens by itself, because tutorials shown up front are mostly skipped and forgotten.
import { STRINGS, type Strings } from "@daftarna/core/i18n";
import { jod } from "@daftarna/core/money";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, startAlign } from "@/theme";
import { Bar } from "./budget";
import { Avatar, Icon, more, Row, styles as ui, type IconName } from "./ui";

const t = STRINGS.jo;
export type TopicId = keyof Strings["guidePages"];

export const GUIDE_TOPICS: { id: TopicId; icon: IconName }[] = [
  { id: "totals", icon: "home" },
  { id: "debt", icon: "repeat" },
  { id: "group", icon: "users" },
  { id: "settle", icon: "bell" },
  { id: "budget", icon: "credit-card" },
];

export function GuideTopic({ id }: { id: TopicId }) {
  const words = t.guidePages[id];
  return (
    <>
      <Text style={s.line}>{words.line}</Text>
      <View style={s.example} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={s.tag}>{t.guideExample}</Text>
        {EXAMPLES[id]}
      </View>
      <View style={s.steps}>
        {words.steps.map((x, n) => (
          <View key={x} style={s.step}>
            {id === "totals"
              ? <View style={[s.dot, { backgroundColor: [colors.owedToMe, colors.iOwe, colors.border][n] }]} />
              : <View style={s.num}><Text style={s.numText}>{n + 1}</Text></View>}
            <Text style={s.stepText}>{x}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function Kind({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={s.kind}>
      <View style={more.emojiBox}><Icon name={icon} color={colors.primary} /></View>
      <Text style={s.kindText}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  line: { fontSize: 16, lineHeight: 27, color: colors.textSecondary, textAlign: startAlign },
  example: { gap: 10, padding: 14, borderRadius: 20, backgroundColor: colors.border },
  tag: { fontSize: 13, fontWeight: "700", color: colors.textSecondary, textAlign: startAlign },
  two: { flexDirection: "row", gap: 10 },
  side: { flex: 1, gap: 2, padding: 12, borderRadius: 14 },
  sideLbl: { fontSize: 14, lineHeight: 24, fontWeight: "700", textAlign: startAlign },
  sideAmt: { fontSize: 20, lineHeight: 30, fontWeight: "800", textAlign: startAlign },
  kind: { flex: 1, alignItems: "center", gap: 8, padding: 10, borderRadius: 14, backgroundColor: colors.card },
  kindText: { fontSize: 14, lineHeight: 22, fontWeight: "700", color: colors.text, textAlign: "center" },
  action: {
    flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    borderRadius: 14, backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.card,
  },
  actionOn: { borderColor: colors.primary },
  budget: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: colors.card },
  steps: { gap: 14, marginTop: 6 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  numText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  dot: { width: 14, height: 14, borderRadius: 7, margin: 7 },
  stepText: { flex: 1, fontSize: 16, lineHeight: 28, color: colors.text, textAlign: startAlign },
});

/** Pictures of the real screens, built from the same pieces but with nothing to press. */
const EXAMPLES: Record<TopicId, ReactNode> = {
  totals: (
    <View style={s.two}>
      <View style={[s.side, { backgroundColor: colors.owedToMeBg }]}>
        <Text style={[s.sideLbl, { color: colors.owedToMe }]}>{t.owedToMe}</Text>
        <Text style={[s.sideAmt, { color: colors.owedToMe }]}>{jod(35_000)}</Text>
      </View>
      <View style={[s.side, { backgroundColor: colors.iOweBg }]}>
        <Text style={[s.sideLbl, { color: colors.iOwe }]}>{t.iOwe}</Text>
        <Text style={[s.sideAmt, { color: colors.iOwe }]}>{jod(15_000)}</Text>
      </View>
    </View>
  ),
  debt: (
    <Row>
      <Avatar name="أحمد" id="+962782222222" />
      <View style={more.grow}>
        <Text style={ui.name}>أحمد</Text>
        <Text style={ui.muted}>{`تاكسي · ${t.today}`}</Text>
      </View>
      <Text style={more.pos}>{`${t.owedShort} ${jod(4_500)}`}</Text>
    </Row>
  ),
  group: (
    <View style={s.two}>
      <Kind icon="file-text" label={t.opBill} />
      <Kind icon="map" label={t.opTrip} />
      <Kind icon="shopping-bag" label={t.opShared} />
    </View>
  ),
  settle: (
    <>
      <Row>
        <View style={more.grow}>
          <Text style={ui.name}>عشاء الخميس</Text>
          <Text style={ui.muted}>{t.daysAgo(12)}</Text>
        </View>
        <Text style={more.pos}>{`${t.owedShort} ${jod(12_500)}`}</Text>
      </Row>
      <View style={s.two}>
        <View style={s.action}><Icon name="bell" size={18} /><Text style={s.kindText}>{t.remind}</Text></View>
        <View style={[s.action, s.actionOn]}><Icon name="check" size={18} color={colors.primary} /><Text style={[s.kindText, { color: colors.primary }]}>{t.paidTag}</Text></View>
      </View>
    </>
  ),
  budget: (
    <View style={s.budget}>
      <View style={more.between}>
        <Text style={ui.name}>بقالة</Text>
        <Text style={more.pos}>{t.leftAmt(jod(67_500))}</Text>
      </View>
      <Bar share={0.44} state="ok" />
      <View style={more.between}>
        <Text style={ui.name}>قهوة</Text>
        <Text style={[more.pos, { color: "#8A5A00" }]}>{t.leftAmt(jod(3_000))}</Text>
      </View>
      <Bar share={0.9} state="near" />
    </View>
  ),
};
