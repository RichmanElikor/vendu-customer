import { View, Text, FlatList, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useCart } from "../context/CartContext";

export default function CartScreen() {
  const { items, updateQuantity, removeItem, total } = useCart();
  const router = useRouter();

  if (items.length === 0) {
    return (
      <View style={styles.container}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Your cart</Text>
        <Text style={styles.empty}>Your cart is empty</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Pressable onPress={() => router.back()} style={styles.backButton}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>

      <Text style={styles.title}>Your cart</Text>

      <FlatList
        data={items}
        keyExtractor={(item) => item.listingId}
        contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <View style={styles.itemCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemPrice}>
                ₦{item.price.toLocaleString()} each
              </Text>
            </View>

            <View style={styles.qtyControls}>
              <Pressable
                style={styles.qtyButton}
                onPress={() => updateQuantity(item.listingId, item.quantity - 1)}>
                <Text style={styles.qtyButtonText}>−</Text>
              </Pressable>
              <Text style={styles.qtyValue}>{item.quantity}</Text>
              <Pressable
                style={styles.qtyButton}
                onPress={() => updateQuantity(item.listingId, item.quantity + 1)}>
                <Text style={styles.qtyButtonText}>+</Text>
              </Pressable>
            </View>

            <Pressable onPress={() => removeItem(item.listingId)} style={styles.removeButton}>
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          </View>
        )}
      />

      <View style={styles.footer}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>₦{total.toLocaleString()}</Text>
        </View>
        <Pressable style={styles.checkoutButton} onPress={() => router.push("/checkout")}>
          <Text style={styles.checkoutButtonText}>Proceed to checkout</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 60, paddingHorizontal: 16 },
  backButton: { marginBottom: 12 },
  backText: { color: "#2563eb", fontSize: 14 },
  title: { fontSize: 22, fontWeight: "bold", marginBottom: 16 },
  empty: { color: "#666", marginTop: 20 },
  itemCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  itemName: { fontSize: 15, fontWeight: "600" },
  itemPrice: { fontSize: 13, color: "#666", marginTop: 4 },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 10 },
  qtyButton: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: "#f1f1f1",
    alignItems: "center",
    justifyContent: "center",
  },
  qtyButtonText: { fontSize: 16, fontWeight: "700" },
  qtyValue: { fontSize: 14, fontWeight: "600", minWidth: 16, textAlign: "center" },
  removeButton: { paddingLeft: 4 },
  removeText: { color: "#dc2626", fontSize: 12 },
  footer: {
    borderTopWidth: 1,
    borderColor: "#eee",
    paddingTop: 16,
    paddingBottom: 24,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  totalLabel: { fontSize: 16, color: "#555" },
  totalValue: { fontSize: 20, fontWeight: "800" },
  checkoutButton: {
    backgroundColor: "#16a34a",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  checkoutButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});