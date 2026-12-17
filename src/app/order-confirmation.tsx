import { BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useCart } from "../context/CartContext";
import { useEffect } from "react";
import { colors, formatNaira } from "../constants/vendu";
import { TicketBackground } from "../components/ticket/TicketParts";
import { forgetCheckout } from "../api/quoteCache";

// Shown once the payment is confirmed: the order is on, the vendor is packing.
export default function OrderConfirmationScreen() {
  const { orderId, paid, deliveryFee } = useLocalSearchParams<{ orderId: string; paid?: string; deliveryFee?: string }>();
  const router = useRouter();
  const { clearCart } = useCart();

  // The order is paid: empty the cart and forget the checkout, so the next one starts fresh.
  useEffect(() => {
    clearCart();
    forgetCheckout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Android back button: home, never back to the payment screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      leaveTo("/");
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fee = Number(deliveryFee || 0);

  // Back to the home page that's already open (checkout, payment and this screen
  // are closed), then on to the orders page if asked. Back can't return to payment.
  function leaveTo(path: "/orders" | "/") {
    if (router.canDismiss()) router.dismissAll();
    else router.replace("/");
    if (path === "/orders") router.push("/orders");
  }

  return (
    <TicketBackground style={styles.screen}>
      <View style={styles.card}>
        <View style={styles.check}>
          <Ionicons name="checkmark" size={40} color={colors.white} />
        </View>
        <Text style={styles.title}>Payment received</Text>
        <Text style={styles.subtitle}>
          Your order is confirmed. The vendor is now selecting and packing your items, and your rider is heading to the
          market.
        </Text>

        {paid ? (
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Paid</Text>
            <Text style={styles.rowValue}>{formatNaira(Number(paid))}</Text>
          </View>
        ) : null}

        {fee > 0 ? (
          <View style={styles.delivery}>
            <Ionicons name="bicycle" size={20} color={colors.purple} />
            <Text style={styles.deliveryText}>
              Have <Text style={styles.bold}>{formatNaira(fee)}</Text> ready for your rider. Pay by cash or transfer when
              your order arrives.
            </Text>
          </View>
        ) : null}

        <Text style={styles.orderId}>Order #{orderId?.slice(0, 8).toUpperCase()}</Text>

        <Pressable style={styles.button} onPress={() => leaveTo("/orders")}>
          <Text style={styles.buttonText}>Track order</Text>
        </Pressable>
        <Pressable style={styles.link} onPress={() => leaveTo("/")}>
          <Text style={styles.linkText}>Back to home</Text>
        </Pressable>
      </View>
    </TicketBackground>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: "center", padding: 24 },
  card: { backgroundColor: colors.white, borderRadius: 40, padding: 26, alignItems: "center", width: "100%", maxWidth: 440, alignSelf: "center" },
  check: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  title: { fontSize: 24, fontWeight: "800", color: colors.ink },
  subtitle: { fontSize: 15, color: colors.muted, textAlign: "center", marginTop: 6, lineHeight: 21 },
  row: { flexDirection: "row", justifyContent: "space-between", alignSelf: "stretch", marginTop: 20, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  rowLabel: { fontSize: 15, color: colors.muted },
  rowValue: { fontSize: 16, fontWeight: "800", color: colors.ink },
  delivery: { flexDirection: "row", gap: 10, alignSelf: "stretch", backgroundColor: colors.lavender, borderRadius: 18, padding: 14, marginTop: 16 },
  deliveryText: { flex: 1, fontSize: 14, color: colors.ink, lineHeight: 20 },
  bold: { fontWeight: "800" },
  orderId: { fontSize: 13, color: colors.muted, marginTop: 16 },
  button: { alignSelf: "stretch", height: 58, borderRadius: 29, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center", marginTop: 16 },
  buttonText: { color: colors.white, fontSize: 17, fontWeight: "800" },
  link: { paddingVertical: 12, marginTop: 4 },
  linkText: { color: colors.purple, fontSize: 15, fontWeight: "700" },
});