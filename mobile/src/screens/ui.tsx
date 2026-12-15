// Small shared pieces for the app's screens. Brand colours from src/theme.ts; touch targets ≥ 44.
import Feather from "@expo/vector-icons/Feather";
import { avatarColors } from "@daftarna/core/friends";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { colors, startAlign } from "@/theme";

export type IconName = ComponentProps<typeof Feather>["name"];

/** Line icons (Feather), as the brand asks: strokes, no emoji in controls. */
export function Icon({ name, size = 22, color = colors.text }: { name: IconName; size?: number; color?: ComponentProps<typeof Feather>["color"] }) {
  return <Feather name={name} size={size} color={color} accessibilityElementsHidden importantForAccessibility="no" />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ label, onPress, disabled, busy, kind = "primary", icon }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean;
  kind?: "primary" | "link" | "outline"; icon?: IconName;
}) {
  const off = disabled || busy;
  if (kind === "link") {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} disabled={off} style={styles.link} hitSlop={8}>
        <Text style={styles.linkText}>{label}</Text>
      </Pressable>
    );
  }
  const outline = kind === "outline";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [styles.btn, outline && styles.btnOutline, off && styles.btnOff, pressed && styles.btnPressed]}
    >
      {busy ? <ActivityIndicator color={outline ? colors.primary : "#FFFFFF"} /> : (
        <View style={styles.btnRow}>
          {icon && <Icon name={icon} size={18} color={outline ? colors.primary : "#FFFFFF"} />}
          <Text style={[styles.btnText, outline && styles.btnTextOutline]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Round icon button for headers (back, close, settings). */
export function IconButton({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, pressed && styles.btnPressed]}>
      <Icon name={name} />
    </Pressable>
  );
}

export function ErrorText({ children }: { children: string }) {
  return children ? <Text style={styles.err} accessibilityLiveRegion="polite">{children}</Text> : null;
}

/** Round initial with a soft colour that stays the same for each person. */
export function Avatar({ name, id, size = 44 }: { name: string; id: string; size?: number }) {
  const { bg, fg } = avatarColors(id);
  return (
    <View style={[styles.av, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={{ color: fg, fontSize: size * 0.42, fontWeight: "700" }}>{name.trim()[0] ?? "؟"}</Text>
    </View>
  );
}

/** Pill-shaped choice (filters, people in the new-debt form). */
export function Chip({ label, selected, onPress, lead }: { label: string; selected?: boolean; onPress: () => void; lead?: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!selected }} onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && styles.btnPressed]}>
      {lead}
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  card: {
    padding: 16, gap: 12, borderRadius: 16, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.card,
  },
  btn: {
    minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 16, backgroundColor: colors.primary,
  },
  btnOutline: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: colors.primary, minHeight: 48 },
  btnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  btnOff: { opacity: 0.5 },
  btnPressed: { opacity: 0.85 },
  btnText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  btnTextOutline: { color: colors.primary, fontSize: 16 },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  linkText: { color: colors.primary, fontSize: 15, fontWeight: "600" },
  iconBtn: {
    width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  err: { color: colors.iOwe, fontSize: 14, textAlign: startAlign },
  input: {
    minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, fontSize: 18, color: colors.text, backgroundColor: colors.card,
  },
  label: { fontSize: 15, fontWeight: "600", color: colors.text, textAlign: startAlign },
  muted: { fontSize: 14, color: colors.textSecondary, textAlign: startAlign },
  av: { alignItems: "center", justifyContent: "center" },
  chip: {
    minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14,
    borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, color: colors.text, fontWeight: "600" },
  chipTextOn: { color: "#FFFFFF" },
  // Line height leaves room for Arabic marks above and below (SPEC: names were cut off)
  h1: { fontSize: 26, lineHeight: 38, fontWeight: "800", color: colors.text, textAlign: startAlign },
  h2: { fontSize: 19, lineHeight: 30, fontWeight: "800", color: colors.text, textAlign: startAlign },
  name: { fontSize: 16, lineHeight: 26, fontWeight: "700", color: colors.text, textAlign: startAlign },
});
