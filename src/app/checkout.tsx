import { useState } from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../context/LocationContext";
import { apiRequest } from "../api/client";
import { colors, formatNaira } from "../constants/vendu";

export default function CheckoutScreen() {
  const { items, total, clearCart } = useCart();
  const { user } = useAuth();
  const { deliveryAddress } = useLocation();
  const router = useRouter();

  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");

  async function handlePlaceOrder() {
    setError("");

    if (items.length === 0) {
      setError("Your cart is empty");
      return;
    }
    if (!deliveryAddress) {
      setError("Please set a delivery address first");
      return;
    }

    // Placing an order needs a verified customer account.
    if (!user) {
      router.push("/login");
      return;
    }

    setPlacing(true);
    try {
      const order = await apiRequest("/orders", {
        method: "POST",
        body: JSON.stringify({
          deliveryAddress: deliveryAddress.address,
          deliveryLatitude: deliveryAddress.latitude,
          deliveryLongitude: deliveryAddress.longitude,
          // The backend picks the vendor, market and real prices.
          // It only needs to know WHICH UNIT and HOW MANY.
          items: items.map((i) => ({ unitId: i.unitId, quantity: i.quantity })),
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
        <Text style={styles.sectionValue}>{deliveryAddress?.address ?? "No address set"}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Items</Text>
        {items.map((item) => (
          <View key={item.unitId} style={styles.itemRow}>
            <Text style={styles.itemText}>
              {item.quantity}x {item.name} ({item.unitLabel}
              {item.unitDetail ? ` · ${item.unitDetail}` : ""})
            </Text>
            <Text style={styles.itemText}>{formatNaira(item.price * item.quantity)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Estimated total</Text>
        <Text style={styles.totalValue}>{formatNaira(total)}</Text>
      </View>
      <Text style={styles.hint}>The final price is confirmed when your order is placed.</Text>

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
          <Text style={styles.buttonText}>{user ? "Place order" : "Continue to verify"}</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 60, paddingHorizontal: 16, backgroundColor: colors.white },
  backButton: { marginBottom: 12 },
  backText: { color: colors.purple, fontSize: 14, fontWeight: "600" },
  title: { fontSize: 22, fontWeight: "bold", marginBottom: 20, color: colors.ink },
  section: { marginBottom: 20 },
  sectionLabel: { fontSize: 13, color: colors.muted, marginBottom: 6, textTransform: "uppercase" },
  sectionValue: { fontSize: 15, fontWeight: "500", color: colors.ink },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    gap: 12,
  },
  itemText: { fontSize: 14, color: colors.ink, flexShrink: 1 },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: 12,
    marginBottom: 6,
  },
  totalLabel: { fontSize: 16, color: colors.muted },
  totalValue: { fontSize: 20, fontWeight: "800", color: colors.ink },
  hint: { fontSize: 12, color: colors.muted, marginBottom: 16 },
  notice: { fontSize: 13, color: "#b45309", marginBottom: 12 },
  error: { color: "#dc2626", marginBottom: 12 },
  button: {
    backgroundColor: colors.purple,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});