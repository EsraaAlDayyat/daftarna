// Phone sign-in: number → SMS code. Native Firebase verifies the phone itself (no reCAPTCHA on most devices).
import type { PhoneSignIn } from "@daftarna/core/backend";
import { STRINGS } from "@daftarna/core/i18n";
import { displayPhone, ltrIsolate, normalizePhone, phoneInputValue } from "@daftarna/core/phone";
import { sendCodeError, signInErrorCode } from "@daftarna/core/signInError";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DEMO_CODE } from "@/data/demoBackend";
import type { NativeBackend } from "@/data/nativeBackend";
import { colors, startAlign } from "@/theme";
import { Button, Card, ErrorText, styles as ui } from "./ui";

const t = STRINGS.jo;

export function Login({ backend }: { backend: NativeBackend }) {
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<PhoneSignIn | null>(null);

  async function sendCode() {
    const p = normalizePhone(phone);
    if (!p) { setErr(t.badPhone); return; }
    setErr(""); setBusy(true);
    try {
      pending.current = await backend.startPhoneSignIn(p);
      setPhone(p); setStep("code");
    } catch (e) {
      // Plain words for the user; the technical code goes to the console only
      console.error("sendCode failed:", signInErrorCode(e), e);
      setErr(sendCodeError(t, e));
    } finally { setBusy(false); }
  }

  async function confirm() {
    setErr(""); setBusy(true);
    try { await pending.current!.confirm(code); }
    catch { setErr(t.wrongCode); setBusy(false); }
    // On success onAuth moves the app on; this screen goes away.
  }

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={s.hero}>
            <Text style={s.title}>{t.appName}</Text>
            <Text style={s.saying}>{t.saying}</Text>
          </View>

          <Card>
            {step === "phone" ? (
              <>
                <Text style={ui.label}>{t.phoneLabel}</Text>
                <View style={s.phoneRow}>
                  <Text style={s.cc}>+962</Text>
                  <TextInput
                    style={[ui.input, s.phoneInput]}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="79 123 4567"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    accessibilityLabel={t.phoneLabel}
                    autoFocus
                    onSubmitEditing={sendCode}
                  />
                </View>
                <Text style={ui.muted}>{t.phoneExample}</Text>
                {backend.mode === "demo" && <Text style={ui.muted}>{t.demoLogin(DEMO_CODE)}</Text>}
                <ErrorText>{err}</ErrorText>
                <Button label={busy ? t.wait : t.sendCode} onPress={sendCode} busy={busy} />
              </>
            ) : (
              <>
                <Text style={ui.muted}>
                  {t.codeSent} <Text style={s.ltr}>{ltrIsolate(displayPhone(phone))}</Text>
                </Text>
                <TextInput
                  style={[ui.input, s.code]}
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
                  placeholder="••••••"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="number-pad"
                  autoComplete="sms-otp"
                  textContentType="oneTimeCode"
                  accessibilityLabel={t.codeLabel}
                  maxLength={6}
                  autoFocus
                  onSubmitEditing={() => { if (code.length === 6) void confirm(); }}
                />
                <ErrorText>{err}</ErrorText>
                <Button label={busy ? t.wait : t.confirm} onPress={confirm} busy={busy} disabled={code.length < 6} />
                <Button kind="link" label={t.changeNumber} onPress={() => { setStep("phone"); setPhone(phoneInputValue(phone)); setCode(""); setErr(""); }} />
              </>
            )}
            <Text style={ui.muted}>{t.secureNote}</Text>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  content: { padding: 20, gap: 20, flexGrow: 1, justifyContent: "center" },
  hero: { alignItems: "center", gap: 6 },
  title: { fontSize: 32, fontWeight: "700", color: colors.primary },
  saying: { fontSize: 16, color: colors.textSecondary, textAlign: "center" },
  // +962 then the number, left to right. The browser preview has no `direction` style: flip the row instead
  phoneRow: { alignItems: "center", gap: 8, ...Platform.select({ web: { flexDirection: "row-reverse" as const }, default: { flexDirection: "row" as const, direction: "ltr" as const } }) },
  cc: { fontSize: 18, color: colors.text, fontWeight: "600" },
  phoneInput: { flex: 1, writingDirection: "ltr", textAlign: startAlign },
  code: { textAlign: "center", letterSpacing: 8, writingDirection: "ltr" },
  ltr: { writingDirection: "ltr", color: colors.text, fontWeight: "700" },
});
