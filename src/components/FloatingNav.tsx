import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCart } from "../context/CartContext";
import { CartPill } from "./CartPill";
import { colors } from "../constants/vendu";

// Bottom bar on the home page.
// Empty cart  -> "Order now" opens the order page.
// Items in it -> the cart pill (bag, number of products, total) opens the
//                order page with the cart sheet already up.
export default function FloatingNav({ onHomePress }: { onHomePress?: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { count } = useCart();

  function openOrder() {
    if (count > 0) {
      // A new value every time, so the order page opens the cart even if it was already open before.
      router.push({ pathname: "/order", params: { cart: String(Date.now()) } });
    } else {
      router.push("/order");
    }
  }

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 4 }]}>
      <Pressable style={styles.side} onPress={onHomePress} accessibilityLabel="Home">
        <Ionicons name="home-outline" size={28} color={colors.purple} />
      </Pressable>

      <CartPill emptyLabel="Order now" onPress={openOrder} />

      <Pressable style={styles.side} onPress={() => router.push("/orders")} accessibilityLabel="Orders">
        <Ionicons name="clipboard-outline" size={28} color={colors.purple} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    zIndex: 30,
  },
  side: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.purple,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
});