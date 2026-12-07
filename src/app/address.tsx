import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useLocation } from "../context/LocationContext";

export default function AddressScreen() {
  const { setDeliveryAddress, locateMe, deliveryAddress } = useLocation();
  const router = useRouter();

  const [mode, setMode] = useState<"choice" | "manual">("choice");
  // Start with the current typed address so it can be edited.
  const [input, setInput] = useState(deliveryAddress && !deliveryAddress.isLiveLocation ? deliveryAddress.address : "");
  const [isFetchingGPS, setIsFetchingGPS] = useState(false);

  async function handleUseCurrentLocation() {
    setIsFetchingGPS(true);
    try {
      // Asks for permission, reads the GPS and keeps following the phone from now on.
      const ok = await locateMe(true);
      if (!ok) {
        Alert.alert(
          "Couldn't get your location",
          "Allow location access for Vendu in Settings and turn on location services, or enter an address manually."
        );
        return;
      }
      leave();
    } finally {
      setIsFetchingGPS(false);
    }
  }

  async function handleContinue() {
    if (!input.trim()) return;
    await setDeliveryAddress({
      address: input.trim(),
      isLiveLocation: false,
    });
    leave();
  }

  // Back to the page that opened this one (home or checkout). On first launch there
  // is nothing behind, so open home. Never opens a second home on top of the first.
  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <View style={styles.container}>
      <Text style={styles.pin}>📍</Text>
      <Text style={styles.title}>Where should we deliver?</Text>
      <Text style={styles.subtitle}>
        We'll find fresh items from the local market nearest to you.
      </Text>

      {deliveryAddress ? (
        <View style={styles.currentBox}>
          <Text style={styles.currentLabel}>
            {deliveryAddress.isLiveLocation ? "Now delivering to your current location" : "Now delivering to"}
          </Text>
          <Text style={styles.currentText} numberOfLines={2}>
            {deliveryAddress.address}
          </Text>
        </View>
      ) : null}

      {mode === "choice" && (
        <>
          <Pressable
            style={styles.button}
            onPress={handleUseCurrentLocation}
            disabled={isFetchingGPS}>
            {isFetchingGPS ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Use my current location</Text>
            )}
          </Pressable>

          <Pressable style={styles.secondaryButton} onPress={() => setMode("manual")}>
            <Text style={styles.secondaryButtonText}>Enter a different address</Text>
          </Pressable>
        </>
      )}

      {mode === "manual" && (
        <>
          <TextInput
            style={styles.input}
            placeholder="Enter delivery address"
            value={input}
            onChangeText={setInput}
            autoFocus
          />
          <Pressable
            style={[styles.button, !input.trim() && styles.buttonDisabled]}
            onPress={handleContinue}
            disabled={!input.trim()}>
            <Text style={styles.buttonText}>Continue</Text>
          </Pressable>
          <Pressable onPress={() => setMode("choice")}>
            <Text style={styles.backLink}>← Back</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24 },
  pin: { fontSize: 40, textAlign: "center", marginBottom: 12 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  subtitle: { color: "#666", textAlign: "center", marginTop: 8, marginBottom: 28 },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 10,
    padding: 14,
    marginBottom: 16,
  },
  button: {
    backgroundColor: "#e2672a",
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
    marginBottom: 12,
  },
  buttonDisabled: { backgroundColor: "#e0c3b5" },
  buttonText: { color: "#fff", fontWeight: "700" },
  secondaryButton: {
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2672a",
  },
  secondaryButtonText: { color: "#e2672a", fontWeight: "700" },
  currentBox: { backgroundColor: "#F5F1FB", borderRadius: 10, padding: 12, marginBottom: 16 },
  currentLabel: { fontSize: 12, color: "#666", marginBottom: 2 },
  currentText: { fontSize: 15, fontWeight: "700", color: "#1A1033" },
  backLink: { textAlign: "center", marginTop: 8, color: "#888" },
});