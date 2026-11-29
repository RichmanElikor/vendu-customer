import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useCart } from "../context/CartContext";
import { colors, formatNaira } from "../constants/vendu";

// The purple cart button: bag with the number of products, and the cart total.
// Used in the bottom bar of the order page and the home page.
export function CartPill({ onPress, emptyLabel = "Cart" }: { onPress: () => void; emptyLabel?: string }) {
  const { count, total } = useCart();
  return (
    <Pressable style={styles.cartPill} onPress={onPress} accessibilityLabel={count > 0 ? `Cart, ${count} products` : emptyLabel}>
      {count > 0 || emptyLabel === "Cart" ? (
        <View style={styles.cartIcon}>
          <Ionicons name="bag-handle-outline" size={22} color={colors.white} />
          {count > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{count}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <Text style={styles.cartText}>{count > 0 ? formatNaira(total, false) : emptyLabel}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cartPill: {
    minWidth: 190,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.purple,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 18,
    shadowColor: colors.purple,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  cartIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FBE7A1",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: { fontSize: 12, fontWeight: "800", color: colors.ink },
  cartText: { color: colors.white, fontSize: 18, fontWeight: "800" },
});