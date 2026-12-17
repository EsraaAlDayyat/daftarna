// Shared pieces of the budget screens: the coloured bar and the "باقي / تجاوز" amount.
// Colour never stands alone: every amount carries the word (SPEC acceptance criteria).
import type { BarState } from "@daftarna/core/budget";
import type { Strings } from "@daftarna/core/i18n";
import { jod, type Fils } from "@daftarna/core/money";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/theme";

/** Bar fill and text colour for each state (design review: normal, near the limit, over). */
export const barColors: Record<BarState, { fill: string; text: string }> = {
  ok: { fill: colors.primary, text: colors.owedToMe },
  near: { fill: "#C98A1B", text: "#8A5A00" },
  over: { fill: colors.iOwe, text: colors.iOwe },
};

export function Bar({ share, state, light }: { share: number; state: BarState; light?: boolean }) {
  return (
    <View style={[s.track, light && s.trackLight]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[s.fill, { width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`, backgroundColor: light ? "#FFFFFF" : barColors[state].fill }]} />
    </View>
  );
}

/** "باقي 12.500 د.أ" or "تجاوز 5 د.أ". */
export function leftText(t: Strings, left: Fils): string {
  return left < 0 ? t.overAmt(jod(-left)) : t.leftAmt(jod(left));
}

export function LeftAmount({ t, left, state, size = 14 }: { t: Strings; left: Fils; state: BarState; size?: number }) {
  return <Text style={[s.left, { fontSize: size, color: barColors[state].text }]}>{leftText(t, left)}</Text>;
}

const s = StyleSheet.create({
  // Bars always fill from the start of the line (the right in Arabic)
  track: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden", flexDirection: "row" },
  trackLight: { backgroundColor: "rgba(255,255,255,0.25)" },
  fill: { height: 8, borderRadius: 4 },
  left: { fontWeight: "700" },
});

/** The moment the screen opened: which month to show and how many days are left in it. */
export function useNow(): number {
  const [now] = useState(() => Date.now());
  return now;
}
