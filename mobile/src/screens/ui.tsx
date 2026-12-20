// Small shared pieces for the app's screens. Brand colours from src/theme.ts; touch targets ≥ 44.
import Feather from "@expo/vector-icons/Feather";
import { avatarColors } from "@daftarna/core/friends";
import { STRINGS } from "@daftarna/core/i18n";
import { useEffect, useRef, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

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
  kind?: "primary" | "link" | "danger" | "outline"; icon?: IconName;
}) {
  const off = disabled || busy;
  if (kind === "link" || kind === "danger") {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} disabled={off} style={[styles.link, off && styles.btnOff]} hitSlop={8}>
        <Text style={[styles.linkText, kind === "danger" && { color: colors.iOwe }]}>{label}</Text>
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
    // minWidth 0: in the browser an <input> is ~20 characters wide by default and won't shrink
    // inside a row without it (the phone field ran past the card's edge)
    minWidth: 0, minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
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
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  screenHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 6 },
  lead: { fontSize: 24 },
  screenBody: { padding: 18, paddingTop: 8, gap: 14, paddingBottom: 32 },
  foot: { padding: 14, paddingBottom: 18, gap: 10, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
  field: { gap: 8 },
  fieldHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 64,
    borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  rowSplit: { padding: 0, paddingEnd: 10 },
  rowTap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 64 },
});

/**
 * A full screen with a title row (back or close), scrolling content and an optional footer that
 * stays above the keyboard. Used by the group screens, which have many steps and long lists.
 */
export function Screen({ title, lead, onBack, close, foot, action, children }: {
  title: string; lead?: string; onBack: () => void; close?: boolean; foot?: ReactNode;
  /** A button at the end of the title row (e.g. edit). */
  action?: ReactNode; children: ReactNode;
}) {
  const label = close ? STRINGS.jo.close : STRINGS.jo.back;
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.screenHead}>
          <IconButton name={close ? "x" : "chevron-right"} label={label} onPress={onBack} />
          {lead ? <Text style={styles.lead} accessibilityElementsHidden importantForAccessibility="no">{lead}</Text> : null}
          <Text style={[styles.h2, styles.fill]} numberOfLines={1} accessibilityRole="header">{title}</Text>
          {action}
        </View>
        <ScrollView contentContainerStyle={styles.screenBody} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        {foot ? <View style={styles.foot}>{foot}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A labelled text box. */
/**
 * Puts the cursor in a field and opens the keyboard once the screen has slid in.
 * `autoFocus` alone often runs during a modal's opening animation on Android, so the field
 * gets the cursor but the keyboard stays closed (ESRAA: «بند جديد» didn't open the keyboard).
 */
export function useFocusOnOpen(enabled = true) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (!enabled) return;
    const id = setTimeout(() => ref.current?.focus(), 350);
    return () => clearTimeout(id);
  }, [enabled]);
  return ref;
}

export function Field({ label, hint, ltr, style, ref, ...input }: ComponentProps<typeof TextInput> & {
  label: string; hint?: string; ltr?: boolean; ref?: Ref<ComponentRef<typeof TextInput>>;
}) {
  return (
    <View style={styles.field}>
      <View style={styles.fieldHead}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.muted}>{hint}</Text> : null}
      </View>
      <TextInput ref={ref} placeholderTextColor={colors.textSecondary} accessibilityLabel={label}
        style={[styles.input, { textAlign: startAlign }, ltr && { writingDirection: "ltr" }, style]} {...input} />
    </View>
  );
}

/**
 * A white row with a border: lists of people, groups and orders. `end` is a separate button
 * at the end of the row (remove, delete), kept outside the row's own tap area.
 */
export function Row({ children, onPress, label, style, end }: {
  children: ReactNode; onPress?: () => void; label?: string; style?: StyleProp<ViewStyle>; end?: ReactNode;
}) {
  if (!onPress) return <View style={[styles.row, style]}>{children}{end}</View>;
  return (
    <View style={[styles.row, styles.rowSplit, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
        style={({ pressed }) => [styles.rowTap, pressed && styles.btnPressed]}>{children}</Pressable>
      {end}
    </View>
  );
}

export const more = StyleSheet.create({
  grow: { flex: 1, gap: 2 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pos: { color: colors.owedToMe, fontWeight: "800", fontSize: 15 },
  neg: { color: colors.iOwe, fontWeight: "800", fontSize: 15 },
  zero: { color: colors.textSecondary, fontWeight: "700", fontSize: 15 },
  amt: { fontSize: 16, fontWeight: "800", color: colors.text },
  emoji: { fontSize: 22 },
  emojiBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.owedToMeBg, alignItems: "center", justifyContent: "center" },
  note: { fontSize: 13, color: colors.textSecondary, textAlign: startAlign, lineHeight: 20 },
  warn: { fontSize: 14, color: "#8A5A00", backgroundColor: "#FFF4E3", padding: 10, borderRadius: 12, overflow: "hidden", textAlign: startAlign },
  sum: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  sumTotal: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, marginTop: 4 },
  big: { alignItems: "center", gap: 4, padding: 18, borderRadius: 20, backgroundColor: colors.primary },
  bigLbl: { color: "#FFFFFF", opacity: 0.9, fontSize: 14, textAlign: "center" },
  bigAmt: { color: "#FFFFFF", fontSize: 32, lineHeight: 44, fontWeight: "800" },
  footRow: { flexDirection: "row", gap: 10 },
});
