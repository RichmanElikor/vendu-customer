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
import * as Location from "expo-location";
import { useLocation } from "../context/LocationContext";

export default function AddressScreen() {
  const { setDeliveryAddress } = useLocation();
  const router = useRouter();

  const [mode, setMode] = useState<"choice" | "manual">("choice");
  const [input, setInput] = useState("");
  const [isFetchingGPS, setIsFetchingGPS] = useState(false);

  async function handleUseCurrentLocation() {
    setIsFetchingGPS(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Location permission needed",
          "Enable location access in Settings, or enter an address manually."
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest,
      });

      const [place] = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      // Build the most specific address we can from whatever fields are populated
      const parts = [
        place?.name,        // landmark/building/POI if available
        place?.street,       // street name if available
        place?.district,     // neighborhood
        place?.subregion,    // LGA-level, only as a fallback
        place?.city,
      ].filter(Boolean);

      // De-duplicate in case name === street or similar
      const uniqueParts = Array.from(new Set(parts));
      const readableAddress = uniqueParts.length > 0
        ? uniqueParts.slice(0, 3).join(", ") // keep it to ~3 parts so it's not overly long
        : "Current location";

      await setDeliveryAddress({
        address: readableAddress,
        isLiveLocation: true,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      leave();
    } catch (e) {
      Alert.alert("Couldn't get your location", "Please try again or enter an address manually.");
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
  backLink: { textAlign: "center", marginTop: 8, color: "#888" },
});