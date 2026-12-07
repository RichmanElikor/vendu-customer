import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, Keyboard } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";

// Sign up / sign in: name and phone number are both required.
// A code is texted to the number; otp.tsx checks it.
export default function LoginScreen() {
  const { requestOtp } = useAuth();
  const router = useRouter();
  // next=checkout when the customer tapped Checkout before signing in.
  const { next } = useLocalSearchParams<{ next?: string }>();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleContinue() {
    setError("");
    Keyboard.dismiss();

    if (name.trim().length < 2) {
      setError("Enter your name");
      return;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      setError("Enter a valid phone number");
      return;
    }

    setLoading(true);
    try {
      const { devCode } = await requestOtp(phone.trim());
      router.push({
        pathname: "/otp",
        params: {
          phone: phone.trim(),
          name: name.trim(),
          ...(next ? { next } : {}),
          ...(devCode ? { devCode } : {}), // only while the server is in test mode
        },
      });
    } catch (err: any) {
      setError(err.message || "Couldn't send code, try again");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Sign up to Vendu</Text>
      <Text style={styles.subtitle}>We'll text you a code to verify your number</Text>

      <TextInput
        style={styles.input}
        placeholder="Your name"
        autoFocus
        autoCapitalize="words"
        textContentType="name"
        value={name}
        onChangeText={setName}
        returnKeyType="next"
      />

      <TextInput
        style={styles.input}
        placeholder="Phone number, e.g. 0803 123 4567"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        value={phone}
        onChangeText={setPhone}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={[styles.button, loading && { opacity: 0.6 }]} onPress={handleContinue} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? "Sending..." : "Continue"}</Text>
      </Pressable>

      <Pressable
        onPress={() => router.push({ pathname: "/email-recovery", params: next ? { next } : {} })}
        style={styles.linkWrap}>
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