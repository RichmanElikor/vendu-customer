import { useState } from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../context/LocationContext";
import { apiRequest } from "../api/client";

export default function CheckoutScreen() {
  const { items, total, clearCart } = useCart();
  const { user } = useAuth();
  const { deliveryAddress } = useLocation();
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");

  async function handlePlaceOrder() {
    setError("");

    // Guest checkout still needs an identity — if not signed in yet,
    // send them to phone sign-in first, then back here once verified.
    if (!user) {
      router.push("/login");
      return;
    }

    setPlacing(true);
    try {
      const order = await apiRequest("/orders", {
        method: "POST",
        body: JSON.stringify({
          deliveryAddress: deliveryAddress?.address,
          deliveryLatitude: deliveryAddress?.latitude,
          deliveryLongitude: deliveryAddress?.longitude,
          items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        }),
      });
      clearCart();
      router.replace({ pathname: "/order-confirmation", params: { orderId: order.id } });
    } catch (err: any) {
      setError(err.message || "Couldn't place your order, try again");
    } finally {
      setPlacing(false);
    }
  }

  return (
    <View style={styles.container}>
      <Pressable onPress={() => router.back()} style={styles.backButton}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>

      <Text style={styles.title}>Review your order</Text>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Delivering to</Text>
        <Text style={styles.sectionValue}>{deliveryAddress?.address}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Items</Text>
        {items.map((item) => (
          <View key={item.listingId} style={styles.itemRow}>
            <Text style={styles.itemText}>
              {item.quantity}x {item.name}
            </Text>
            <Text style={styles.itemText}>
              ₦{(item.price * item.quantity).toLocaleString()}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={styles.totalValue}>₦{total.toLocaleString()}</Text>
      </View>

      {!user && (
        <Text style={styles.notice}>
          You'll need to verify your phone number to place this order
        </Text>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.button} onPress={handlePlaceOrder} disabled={placing}>
        {placing ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>
            {user ? "Place order" : "Continue to verify"}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 60, paddingHorizontal: 16 },
  backButton: { marginBottom: 12 },
  backText: { color: "#2563eb", fontSize: 14 },
  title: { fontSize: 22, fontWeight: "bold", marginBottom: 20 },
  section: { marginBottom: 20 },
  sectionLabel: { fontSize: 13, color: "#888", marginBottom: 6, textTransform: "uppercase" },
  sectionValue: { fontSize: 15, fontWeight: "500" },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  itemText: { fontSize: 14 },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderColor: "#eee",
    paddingTop: 12,
    marginBottom: 20,
  },
  totalLabel: { fontSize: 16, color: "#555" },
  totalValue: { fontSize: 20, fontWeight: "800" },
  notice: { fontSize: 13, color: "#b45309", marginBottom: 12 },
  error: { color: "red", marginBottom: 12 },
  button: {
    backgroundColor: "#16a34a",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});