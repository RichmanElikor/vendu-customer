import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";

export default function LoginScreen() {
  const { requestOtp } = useAuth();
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleContinue() {
    setError("");

    if (phone.trim().length < 10) {
      setError("Enter a valid phone number");
      return;
    }

    setLoading(true);
    try {
      await requestOtp(phone.trim());
      router.push({ pathname: "/otp", params: { phone: phone.trim() } });
    } catch (err: any) {
      setError(err.message || "Couldn't send code, try again");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Sign in to Vendu</Text>
      <Text style={styles.subtitle}>
        We'll text you a code to verify your number
      </Text>

      <TextInput
        style={styles.input}
        placeholder="Phone number"
        keyboardType="phone-pad"
        autoFocus
        value={phone}
        onChangeText={setPhone}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.button} onPress={handleContinue} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? "Sending..." : "Continue"}</Text>
      </Pressable>

      <Pressable onPress={() => router.push("/email-recovery")} style={styles.linkWrap}>
        <Text style={styles.link}>Lost access to your phone? Use email instead</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24 },
  title: { fontSize: 24, fontWeight: "bold", marginBottom: 8 },
  subtitle: { fontSize: 14, color: "#666", marginBottom: 24 },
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
});