import { useState, useEffect } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { finishSignIn } from "../navigation/flow";

const RESEND_COOLDOWN_SECONDS = 60;

export default function OtpScreen() {
  const params = useLocalSearchParams<{ phone: string; name?: string; next?: string; devCode?: string }>();
  const phone = params.phone;
  const { verifyOtp, requestOtp } = useAuth();
  const router = useRouter();

  // Test mode only: the server sends the code back instead of texting it.
  const [devCode, setDevCode] = useState(params.devCode ?? "");
  const [code, setCode] = useState(params.devCode ?? "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleVerify() {
    setError("");
    if (code.trim().length < 4) {
      setError("Enter the code you received");
      return;
    }

    setLoading(true);
    try {
      await verifyOtp(phone, code.trim(), params.name || undefined);
      // Close login and this screen so swiping back can't return to them,
      // then continue to checkout if that's where the customer was going.
      finishSignIn(router, 2, params.next);
    } catch (err: any) {
      setError(err.message || "Invalid or expired code");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError("");
    try {
      const result = await requestOtp(phone);
      if (result.devCode) {
        setDevCode(result.devCode);
        setCode(result.devCode);
      }
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err: any) {
      setError(err.message || "Couldn't resend code");
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Enter the code</Text>
      <Text style={styles.subtitle}>Sent to {phone}</Text>

      {devCode ? (
        <View style={styles.testBox}>
          <Text style={styles.testTitle}>Test mode: no SMS was sent</Text>
          <Text style={styles.testText}>
            Your code is <Text style={styles.testCode}>{devCode}</Text>. Real customers get it by SMS once test mode is off.
          </Text>
        </View>
      ) : null}

      <TextInput
        style={styles.input}
        placeholder="6-digit code"
        keyboardType="number-pad"
        autoFocus
        maxLength={6}
        value={code}
        onChangeText={setCode}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={[styles.button, loading && { opacity: 0.6 }]} onPress={handleVerify} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? "Verifying..." : "Verify"}</Text>
      </Pressable>

      <Pressable onPress={handleResend} disabled={cooldown > 0} style={styles.linkWrap}>
        <Text style={[styles.link, cooldown > 0 && styles.linkDisabled]}>
          {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24 },
  title: { fontSize: 24, fontWeight: "bold", marginBottom: 8 },
  subtitle: { fontSize: 14, color: "#666", marginBottom: 24 },
  testBox: {
    backgroundColor: "#FFF4E0",
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  testTitle: { fontSize: 13, fontWeight: "700", color: "#8A4B00", marginBottom: 4 },
  testText: { fontSize: 13, color: "#8A4B00", lineHeight: 19 },
  testCode: { fontWeight: "800", fontSize: 15, letterSpacing: 2 },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  error: { color: "red", marginBottom: 12 },
  button: {
    backgroundColor: "#2563eb",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontWeight: "600" },
  linkWrap: { marginTop: 20, alignItems: "center" },
  link: { color: "#2563eb", fontSize: 13 },
  linkDisabled: { color: "#999" },
});