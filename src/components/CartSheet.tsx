import { useEffect, useRef, useState } from "react";
import {
  Animated,
  BackHandler,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCart } from "../context/CartContext";
import { colors, formatNaira, formatQty } from "../constants/vendu";

// How much of the screen the cart covers. Lower = more dimmed space above.
const SHEET_RATIO = 0.76;

export function CartSheet({
  visible,
  onClose,
  onCheckout,
}: {
  visible: boolean;
  onClose: () => void;
  onCheckout: () => void;
}) {
  const { items, updateQuantity, removeItem, total, count } = useCart();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const sheetH = Math.round(height * SHEET_RATIO);

  const [mounted, setMounted] = useState(visible);
  const slide = useRef(new Animated.Value(sheetH)).current; // 0 = fully open
  const drag = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(0)).current;

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Slide in / out
  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
      slide.setValue(sheetH);
      Animated.parallel([
        Animated.timing(slide, { toValue: 0, duration: 260, useNativeDriver: false }),
        Animated.timing(dim, { toValue: 1, duration: 260, useNativeDriver: false }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(slide, { toValue: sheetH, duration: 220, useNativeDriver: false }),
        Animated.timing(dim, { toValue: 0, duration: 220, useNativeDriver: false }),
      ]).start(() => setMounted(false));
    }
  }, [visible]);

  // Android back button closes the cart
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, [visible]);

  // Drag the top of the sheet down to close it
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 110 || g.vy > 0.9) closeRef.current();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
      },
      onPanResponderTerminate: () =>
        Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start(),
    })
  ).current;

  if (!mounted) return null;

  return (
    <View style={styles.overlay}>
      {/* Dimmed Order page behind: tap to close */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: dim }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close cart" />
      </Animated.View>

      <Animated.View
        style={[
          styles.sheet,
          {
            height: sheetH,
            paddingBottom: Math.max(insets.bottom, 12),
            transform: [{ translateY: Animated.add(slide, drag) }],
          },
        ]}>
        <View {...pan.panHandlers}>
          <View style={styles.handleWrap}>
            <View style={styles.handle} />
          </View>
          <View style={styles.headRow}>
            <View>
              <Text style={styles.title}>Your cart</Text>
              {count > 0 ? (
                <Text style={styles.sub}>
                  {count} {count === 1 ? "product" : "products"}
                </Text>
              ) : null}
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close cart">
              <Ionicons name="chevron-down" size={22} color={colors.purpleDark} />
            </Pressable>
          </View>
        </View>

        {items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>Your cart is empty</Text>
            <Pressable style={styles.browseBtn} onPress={onClose}>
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
            </ScrollView>

            {/* Always visible at the bottom */}
            <View style={styles.footer}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{formatNaira(total)}</Text>
              </View>
              <Pressable style={styles.checkoutBtn} onPress={onCheckout}>
                <Text style={styles.checkoutText}>Checkout</Text>
              </Pressable>
            </View>
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 100, elevation: 100 },
  dim: { backgroundColor: "rgba(0,0,0,0.42)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.white,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    paddingHorizontal: 16,
  },
  handleWrap: { alignItems: "center", paddingTop: 10, paddingBottom: 14 },
  handle: { width: 52, height: 5, borderRadius: 3, backgroundColor: "#D3CDE0" },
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