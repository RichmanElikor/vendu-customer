import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCart } from "../context/CartContext";
import { colors, formatNaira, formatQty } from "../constants/vendu";

export default function CartScreen() {
  const { items, updateQuantity, removeItem, total, count } = useCart();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const close = () => router.back();

  return (
    <View style={styles.root}>
      {/* Makes this screen a sheet that slides over the Order page */}
      <Stack.Screen
        options={{
          headerShown: false,
          presentation: "transparentModal",
          animation: "slide_from_bottom",
          contentStyle: { backgroundColor: "transparent" },
        }}
      />

      {/* Dimmed area: tap it to go back */}
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close cart" />

      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable onPress={close} style={styles.handleWrap} accessibilityLabel="Close cart">
          <View style={styles.handle} />
        </Pressable>

        <View style={styles.headRow}>
          <View>
            <Text style={styles.title}>Your cart</Text>
            {count > 0 ? (
              <Text style={styles.sub}>
                {count} {count === 1 ? "product" : "products"}
              </Text>
            ) : null}
          </View>
          <Pressable onPress={close} style={styles.closeBtn} accessibilityLabel="Close cart">
            <Ionicons name="chevron-down" size={22} color={colors.purpleDark} />
          </Pressable>
        </View>

        {items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>Your cart is empty</Text>
            <Pressable style={styles.browseBtn} onPress={close}>
              <Text style={styles.browseText}>Browse items</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Only this part scrolls */}
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
              showsVerticalScrollIndicator={false}>
              {items.map((item) => (
                <View key={item.unitId} style={styles.itemCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemUnit}>
                      1 {item.unitLabel}
                      {item.unitDetail ? ` · ${item.unitDetail}` : ""}
                    </Text>
                    <Text style={styles.itemPrice}>{formatNaira(item.price)} each</Text>
                  </View>

                  <View style={styles.qtyControls}>
                    <Pressable
                      style={styles.qtyButton}
                      onPress={() => updateQuantity(item.unitId, item.quantity - 0.5)}>
                      <Text style={styles.qtyButtonText}>−</Text>
                    </Pressable>
                    <Text style={styles.qtyValue}>{formatQty(item.quantity)}</Text>
                    <Pressable
                      style={styles.qtyButton}
                      onPress={() => updateQuantity(item.unitId, item.quantity + 0.5)}>
                      <Text style={styles.qtyButtonText}>+</Text>
                    </Pressable>
                  </View>

                  <Pressable onPress={() => removeItem(item.unitId)}>
                    <Text style={styles.removeText}>Remove</Text>
                  </Pressable>
                </View>
              ))}

              <Pressable style={styles.addMore} onPress={close}>
                <Ionicons name="add" size={18} color={colors.purple} />
                <Text style={styles.addMoreText}>Add more items</Text>
              </Pressable>
            </ScrollView>

            {/* Always visible at the bottom */}
            <View style={styles.footer}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{formatNaira(total)}</Text>
              </View>
              <Pressable style={styles.checkoutBtn} onPress={() => router.replace("/checkout")}>
                <Text style={styles.checkoutText}>Checkout</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "transparent" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(20,8,40,0.45)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "84%",
    backgroundColor: colors.white,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    paddingHorizontal: 16,
  },
  handleWrap: { alignItems: "center", paddingVertical: 10 },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: "#D9D3E6" },
  headRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  title: { fontSize: 22, fontWeight: "800", color: colors.ink },
  sub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.lavender,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyBox: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  empty: { color: colors.muted, fontSize: 16 },
  browseBtn: { backgroundColor: colors.purple, paddingHorizontal: 24, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  browseText: { color: colors.white, fontWeight: "800", fontSize: 15 },

  itemCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  itemName: { fontSize: 16, fontWeight: "800", color: colors.ink },
  itemUnit: { fontSize: 13, color: colors.purple, marginTop: 2, fontWeight: "700" },
  itemPrice: { fontSize: 13, color: colors.muted, marginTop: 4 },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 8 },
  qtyButton: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  qtyButtonText: { fontSize: 17, fontWeight: "800", color: colors.purpleDark },
  qtyValue: { fontSize: 15, fontWeight: "800", minWidth: 24, textAlign: "center", color: colors.ink },
  removeText: { color: "#dc2626", fontSize: 12, fontWeight: "600" },

  addMore: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10 },
  addMoreText: { color: colors.purple, fontWeight: "800", fontSize: 14 },

  footer: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 12 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  totalLabel: { fontSize: 15, fontWeight: "800", color: colors.ink },
  totalValue: { fontSize: 17, fontWeight: "800", color: colors.ink },
  checkoutBtn: {
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  checkoutText: { color: colors.white, fontWeight: "800", fontSize: 16 },
});