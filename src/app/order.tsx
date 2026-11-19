import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiRequest } from "../api/client";
import { useCart } from "../context/CartContext";
import { CartSheet } from "../components/CartSheet";
import { colors, formatNaira, formatQty } from "../constants/vendu";

type Unit = { id: string; label: string; detail: string | null; price: number };
type Product = {
  id: string;
  name: string;
  category: string | null;
  imageUrl: string | null;
  units: Unit[];
};

const ROW_H = 30; // height of one line in the picker
const MAX_QTY = 30;

const pretty = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/* ------------------------------------------------------------------ */
/* Wheel: a small vertical picker. 3 lines visible, middle one is     */
/* the selected one, the lines above/below are faded.                 */
/* ------------------------------------------------------------------ */
type WheelRow = { key: string; text: string };

function Wheel({
  rows,
  index,
  onChange,
  align,
}: {
  rows: WheelRow[];
  index: number;
  onChange: (i: number) => void;
  align: "flex-start" | "flex-end";
}) {
  const ref = useRef<ScrollView>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [live, setLive] = useState(index);

  useEffect(() => {
    const t = setTimeout(() => ref.current?.scrollTo({ y: index * ROW_H, animated: false }), 0);
    return () => {
      clearTimeout(t);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    const i = Math.max(0, Math.min(rows.length - 1, Math.round(y / ROW_H)));
    if (i !== live) setLive(i);
    // When scrolling pauses, snap to the nearest line and save the choice.
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      ref.current?.scrollTo({ y: i * ROW_H, animated: true });
      onChange(i);
    }, 110);
  }

  return (
    <View style={styles.wheel}>
      <View pointerEvents="none" style={styles.wheelBand} />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        snapToInterval={ROW_H}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={handleScroll}
        contentContainerStyle={{ paddingVertical: ROW_H }}>
        {rows.map((r, i) => {
          const d = Math.abs(i - live);
          return (
            <Pressable
              key={r.key}
              onPress={() => {
                setLive(i);
                ref.current?.scrollTo({ y: i * ROW_H, animated: true });
                onChange(i);
              }}
              style={[styles.wheelRow, { alignItems: align }]}>
              <Text
                numberOfLines={1}
                style={[styles.wheelText, d === 0 ? styles.wheelTextOn : { opacity: d === 1 ? 0.4 : 0.12 }]}>
                {r.text}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* The small white box under a product: unit (left), quantity (right) */
/* and the Add to cart button that shows the total.                   */
/* ------------------------------------------------------------------ */
function UnitPicker({
  product,
  onAdd,
}: {
  product: Product;
  onAdd: (unit: Unit, qty: number) => void;
}) {
  const [unitIdx, setUnitIdx] = useState(0);
  const [qtyIdx, setQtyIdx] = useState(0);

  const unit = product.units[unitIdx];
  const qty = (qtyIdx + 1) * 0.5; // 0.5, 1, 1.5, 2 ...

  const unitRows = useMemo(
    () =>
      product.units.map((u) => ({
        key: u.id,
        text: u.detail ? `${u.label} · ${u.detail}` : u.label,
      })),
    [product]
  );
  const qtyRows = useMemo(
    () =>
      Array.from({ length: MAX_QTY * 2 }, (_, i) => {
        const q = (i + 1) * 0.5;
        return { key: String(q), text: formatQty(q) };
      }),
    []
  );

  return (
    <View style={styles.popover}>
      <View style={styles.notch} />
      <View style={styles.popRow}>
        <View style={{ flex: 1 }}>
          <Wheel rows={unitRows} index={unitIdx} onChange={setUnitIdx} align="flex-start" />
        </View>
        <View style={{ width: 50 }}>
          <Wheel rows={qtyRows} index={qtyIdx} onChange={setQtyIdx} align="flex-end" />
        </View>
        <Pressable style={styles.addBtn} onPress={() => onAdd(unit, qty)}>
          <Text style={styles.addBtnLabel}>Add to cart</Text>
          <Text style={styles.addBtnPrice}>{formatNaira(unit.price * qty, false)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Thumb({ name, imageUrl }: { name: string; imageUrl: string | null }) {
  if (imageUrl) return <Image source={{ uri: imageUrl }} style={styles.thumb} />;
  return (
    <View style={[styles.thumb, styles.thumbFallback]}>
      <Text style={styles.thumbLetter}>{name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* The Order page                                                      */
/* ------------------------------------------------------------------ */
export default function OrderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { addItem, count, total } = useCart();

  const [products, setProducts] = useState<Product[]>([]);
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [retryKey, setRetryKey] = useState(0);
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const { cart } = useLocalSearchParams<{ cart?: string }>();
  useEffect(() => {
    if (cart === "1") setCartOpen(true);
  }, [cart]);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    setState("loading");
    apiRequest("/browse")
      .then((data) => {
        if (!alive) return;
        setProducts(Array.isArray(data) ? data : []);
        setState("ready");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [retryKey]);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(products.map((p) => p.category).filter(Boolean) as string[]))],
    [products]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) => p.units.length > 0 && (cat === "All" || p.category === cat) && p.name.toLowerCase().includes(q)
    );
  }, [products, cat, query]);

  function flash(msg: string) {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 2500);
  }

  function handleAdd(product: Product, unit: Unit, qty: number) {
    addItem(
      {
        unitId: unit.id,
        productId: product.id,
        name: product.name,
        unitLabel: unit.label,
        unitDetail: unit.detail,
        price: unit.price,
      },
      qty
    );
    setOpenId(null);
    flash(`Added ${formatQty(qty)} × ${unit.label} of ${product.name}`);
  }

  return (
    <View style={styles.screen}>
      {/* Header */}
      <ImageBackground
        source={require("../assets/images/market-hero.jpg")}
        style={[styles.header, { paddingTop: insets.top + 14 }]}
        resizeMode="cover">
        <View style={styles.headerShade} pointerEvents="none" />
        <Text style={styles.headerTitle}>Market Items</Text>

        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={20} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search rice, tomatoes, fish…"
              placeholderTextColor={colors.muted}
              style={styles.searchInput}
            />
          </View>
          <Pressable
            style={styles.noteBtn}
            onPress={() => flash("Write-your-list is coming soon")}
            accessibilityLabel="Write or snap your shopping list">
            <Ionicons name="create-outline" size={24} color={colors.white} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 14 }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
          {categories.map((c) => (
            <Pressable
              key={c}
              onPress={() => setCat(c)}
              style={[styles.chip, cat === c && styles.chipOn]}>
              <Text style={[styles.chipText, cat === c && styles.chipTextOn]}>
                {c === "All" ? "All" : pretty(c)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </ImageBackground>

      {/* Product list */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 12 }}
        keyboardShouldPersistTaps="handled">
        {state === "loading" ? (
          <ActivityIndicator color={colors.purple} style={{ marginTop: 40 }} />
        ) : state === "error" ? (
          <View style={styles.center}>
            <Text style={styles.muted}>Couldn't load products.</Text>
            <Pressable onPress={() => setRetryKey((k) => k + 1)}>
              <Text style={styles.retry}>Try again</Text>
            </Pressable>
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.muted}>No products found.</Text>
          </View>
        ) : (
          visible.map((p) => {
            const open = openId === p.id;
            const first = p.units[0];
            return (
              <View key={p.id}>
                <Pressable
                  onPress={() => setOpenId(open ? null : p.id)}
                  style={[styles.card, open && styles.cardOpen]}>
                  <Thumb name={p.name} imageUrl={p.imageUrl} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardName} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      1 {first.label.toLowerCase()}
                      {first.detail ? ` · ${first.detail}` : ""}
                    </Text>
                  </View>
                  <Text style={styles.cardPrice}>{formatNaira(first.price, false)}</Text>
                </Pressable>
                {open ? (
                  <UnitPicker key={p.id} product={p} onAdd={(unit, qty) => handleAdd(p, unit, qty)} />
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Little message pill */}
      {notice ? (
        <View style={[styles.notice, { bottom: Math.max(insets.bottom, 12) + 90 }]} pointerEvents="none">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      {/* Bottom bar: home · cart · orders */}
      <View pointerEvents="box-none" style={[styles.bar, { bottom: Math.max(insets.bottom, 12) + 4 }]}>
        <Pressable style={styles.side} onPress={() => router.replace("/")} accessibilityLabel="Home">
          <Ionicons name="home-outline" size={28} color={colors.purple} />
        </Pressable>

        <Pressable style={styles.cartPill} onPress={() => setCartOpen(true)}>
          <View style={styles.cartIcon}>
            <Ionicons name="bag-handle-outline" size={22} color={colors.white} />
            {count > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{count}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.cartText}>{count > 0 ? formatNaira(total, false) : "Cart"}</Text>
        </Pressable>

        <Pressable style={styles.side} onPress={() => router.push("/orders")} accessibilityLabel="My orders">
          <Ionicons name="clipboard-outline" size={28} color={colors.purple} />
        </Pressable>
      </View>

      <CartSheet
        visible={cartOpen}
        onClose={() => setCartOpen(false)}
        onCheckout={() => {
          setCartOpen(false);
          router.push("/checkout");
        }}
      />
    </View>
  );
}

const shadow = {
  shadowColor: colors.purple,
  shadowOpacity: 0.25,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 8 },
  elevation: 8,
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.lavender },

  // header
  header: { paddingBottom: 18, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: "hidden", backgroundColor: colors.heroBg },
  headerShade: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(26,8,52,0.45)" },
  headerTitle: { color: colors.white, fontSize: 22, fontWeight: "800", textAlign: "center" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, marginTop: 18 },
  searchBar: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 10,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink, outlineStyle: "none" } as any,
  noteBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  chip: { height: 38, paddingHorizontal: 18, borderRadius: 19, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: colors.purple },
  chipText: { fontSize: 15, fontWeight: "700", color: colors.ink },
  chipTextOn: { color: colors.white },

  // product card
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: 12,
    borderWidth: 2,
    borderColor: "transparent",
  },
  cardOpen: { borderColor: colors.purple },
  thumb: { width: 64, height: 64, borderRadius: 32 },
  thumbFallback: { backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  thumbLetter: { fontSize: 22, fontWeight: "800", color: colors.purple },
  cardName: { fontSize: 18, fontWeight: "800", color: colors.ink },
  cardSub: { fontSize: 14, color: colors.muted, marginTop: 4 },
  cardPrice: { fontSize: 16, fontWeight: "800", color: colors.purple },

  // picker box (3 lines tall)
  popover: {
    alignSelf: "flex-end",
    width: "92%",
    marginTop: 10,
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 8,
    ...shadow,
  },
  notch: {
    position: "absolute",
    top: -6,
    right: 44,
    width: 14,
    height: 14,
    backgroundColor: colors.white,
    transform: [{ rotate: "45deg" }],
  },
  popRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  wheel: { height: ROW_H * 3, overflow: "hidden" },
  wheelBand: {
    position: "absolute",
    top: ROW_H,
    left: 0,
    right: 0,
    height: ROW_H,
    borderRadius: 10,
    backgroundColor: colors.lavender,
  },
  wheelRow: { height: ROW_H, justifyContent: "center", paddingHorizontal: 8 },
  wheelText: { fontSize: 14, fontWeight: "600", color: colors.ink },
  wheelTextOn: { fontSize: 15, fontWeight: "800" },
  addBtn: {
    width: 104,
    height: ROW_H * 3,
    borderRadius: 14,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  addBtnLabel: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontWeight: "700" },
  addBtnPrice: { color: colors.white, fontSize: 16, fontWeight: "800", marginTop: 2 },

  // states
  center: { alignItems: "center", marginTop: 40, gap: 8 },
  muted: { color: colors.muted, fontSize: 15 },
  retry: { color: colors.purple, fontWeight: "800", fontSize: 15 },

  // notice
  notice: {
    position: "absolute",
    alignSelf: "center",
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 18,
    zIndex: 40,
  },
  noticeText: { color: colors.white, fontSize: 14, fontWeight: "600" },

  // bottom bar
  bar: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 14, zIndex: 30 },
  side: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
  },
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
    ...shadow,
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