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

function Check({ on }: { on: boolean }) {
  return (
    <View style={[styles.check, on && styles.checkOn]}>
      {on ? <Ionicons name="checkmark" size={16} color={colors.white} /> : null}
    </View>
  );
}

export function CartSheet({
  visible,
  onClose,
  onCheckout,
  topPassThrough = 0,
  actionLabel = "Checkout",
  actionAlign = "full",
}: {
  visible: boolean;
  onClose: () => void;
  onCheckout: () => void;
  // "Checkout" from the order page; "Proceed" when editing the cart from checkout.
  actionLabel?: string;
  // "full": wide button. "right": compact button at the right end.
  actionAlign?: "full" | "right";
  // Height at the top of the screen whose taps reach the page behind
  // (the order page's search bar and categories). The page closes the cart itself.
  topPassThrough?: number;
}) {
  const { items, updateQuantity, removeItems, total, count, preferredVendor, setPreferredVendor } = useCart();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const sheetH = Math.round(height * SHEET_RATIO);

  const [selected, setSelected] = useState<string[]>([]);
  const ids = items.map((i) => i.unitId);
  const picked = selected.filter((id) => ids.includes(id));
  const allPicked = items.length > 0 && picked.length === items.length;

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }
  function toggleAll() {
    setSelected(allPicked ? [] : ids);
  }
  function trash() {
    if (picked.length === 0) return;
    removeItems(picked);
    setSelected([]);
  }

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
    <View style={styles.overlay} pointerEvents="box-none">
      {/* Dimmed Order page behind: tap to close and keep shopping.
          The top strip lets taps through to the search bar and categories. */}
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.dim, { opacity: dim }]}>
        <View pointerEvents="none" style={{ height: topPassThrough }} />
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

        {preferredVendor ? (
          <View style={styles.vendorRow}>
            <Ionicons name="storefront-outline" size={18} color={colors.purple} />
            <Text style={styles.vendorText} numberOfLines={1}>
              Rebooking <Text style={{ fontWeight: "800" }}>{preferredVendor.name}</Text>
            </Text>
            <Pressable onPress={() => setPreferredVendor(null)} hitSlop={8} accessibilityLabel="Stop rebooking">
              <Ionicons name="close" size={18} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}

        {items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>Your cart is empty</Text>
            <Pressable style={styles.browseBtn} onPress={onClose}>
              <Text style={styles.browseText}>Browse items</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Select all + trash */}
            <View style={styles.toolbar}>
              <Pressable style={styles.selectAll} onPress={toggleAll}>
                <Check on={allPicked} />
                <Text style={styles.selectAllText}>
                  Select all{picked.length > 0 ? ` (${picked.length})` : ""}
                </Text>
              </Pressable>
              <Pressable
                onPress={trash}
                disabled={picked.length === 0}
                style={[styles.trashBtn, picked.length === 0 && { opacity: 0.35 }]}
                accessibilityLabel="Delete selected items">
                <Ionicons name="trash-outline" size={20} color="#dc2626" />
              </Pressable>
            </View>

            {/* Only this part scrolls */}
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
              showsVerticalScrollIndicator={false}>
              {items.map((item) => {
                const on = picked.includes(item.unitId);
                return (
                  <View key={item.unitId} style={[styles.itemCard, on && { borderColor: colors.purple }]}>
                    <Pressable style={styles.itemLeft} onPress={() => toggle(item.unitId)}>
                      <Check on={on} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{item.name}</Text>
                        <Text style={styles.itemUnit}>
                          1 {item.unitLabel}
                          {item.unitDetail ? ` · ${item.unitDetail}` : ""}
                        </Text>
                        <Text style={styles.itemPrice}>{formatNaira(item.price)} each</Text>
                      </View>
                    </Pressable>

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
                  </View>
                );
              })}
            </ScrollView>

            {/* Always visible at the bottom */}
            <View style={styles.footer}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{formatNaira(total)}</Text>
              </View>
              <Pressable style={[styles.checkoutBtn, actionAlign === "right" && styles.checkoutBtnRight]} onPress={onCheckout}>
                <Text style={styles.checkoutText}>{actionLabel}</Text>
                {actionAlign === "right" ? <Ionicons name="arrow-forward" size={18} color={colors.white} /> : null}
              </Pressable>
            </View>
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, elevation: 100 },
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
  headRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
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

  vendorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.lavender,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 12,
  },
  vendorText: { flex: 1, fontSize: 14, color: colors.ink },

  toolbar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  selectAll: { flexDirection: "row", alignItems: "center", gap: 10 },
  selectAllText: { fontSize: 15, fontWeight: "700", color: colors.ink },
  trashBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
  },

  check: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#C9C3D8",
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: colors.purple, borderColor: colors.purple },

  emptyBox: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  empty: { color: colors.muted, fontSize: 16 },
  browseBtn: { backgroundColor: colors.purple, paddingHorizontal: 24, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  browseText: { color: colors.white, fontWeight: "800", fontSize: 15 },

  itemCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  itemLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  itemName: { fontSize: 16, fontWeight: "800", color: colors.ink },
  itemUnit: { fontSize: 13, color: colors.purple, marginTop: 2, fontWeight: "700" },
  itemPrice: { fontSize: 13, color: colors.muted, marginTop: 4 },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 8 },
  qtyButton: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  qtyButtonText: { fontSize: 17, fontWeight: "800", color: colors.purpleDark },
  qtyValue: { fontSize: 15, fontWeight: "800", minWidth: 24, textAlign: "center", color: colors.ink },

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
  checkoutBtnRight: {
    alignSelf: "flex-end",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 32,
    minWidth: 170,
  },
  checkoutText: { color: colors.white, fontWeight: "800", fontSize: 16 },
});