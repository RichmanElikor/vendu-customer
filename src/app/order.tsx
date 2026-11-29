import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCart } from "../context/CartContext";
import { CartSheet } from "../components/CartSheet";
import { CartPill } from "../components/CartPill";
import { ProductItem } from "../components/products/ProductItem";
import { Product, Unit, loadCatalog, peekCatalog } from "../api/catalog";
import { colors, formatQty } from "../constants/vendu";

const HERO = require("../assets/images/market-hero.jpg");

const pretty = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

export default function OrderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { addItem } = useCart();

  // Show what we already have straight away, then refresh.
  const [products, setProducts] = useState<Product[]>(() => peekCatalog() ?? []);
  const [state, setState] = useState<"loading" | "error" | "ready">(() => (peekCatalog() ? "ready" : "loading"));
  const [retryKey, setRetryKey] = useState(0);
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [headerH, setHeaderH] = useState(0);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // /order?cart=... opens the cart (from the home page's cart button, or /cart).
  const { cart } = useLocalSearchParams<{ cart?: string }>();
  useEffect(() => {
    if (cart) setCartOpen(true);
  }, [cart]);

  useEffect(() => {
    let alive = true;
    if (!peekCatalog()) setState("loading");
    loadCatalog()
      .then((data) => {
        if (!alive) return;
        setProducts(data);
        setState("ready");
      })
      .catch(() => alive && !peekCatalog() && setState("error"));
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
    return products.filter((p) => (cat === "All" || p.category === cat) && p.name.toLowerCase().includes(q));
  }, [products, cat, query]);

  function flash(msg: string) {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 2500);
  }

  const toggle = useCallback((id: string) => setOpenId((cur) => (cur === id ? null : id)), []);

  const handleAdd = useCallback(
    (product: Product, unit: Unit, qty: number) => {
      addItem(
        {
          unitId: unit.id,
          productId: product.id,
          name: product.name,
          unitLabel: unit.label,
          unitDetail: unit.detail ?? undefined,
          price: unit.price,
        },
        qty
      );
      setOpenId(null);
      flash(`Added ${formatQty(qty)} × ${unit.label} of ${product.name}`);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [addItem]
  );

  // Tapping the search bar or a category while the cart is up drops the cart
  // so the customer is back on the order page.
  function pickCategory(c: string) {
    setCat(c);
    setCartOpen(false);
  }

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View
        style={[styles.header, { paddingTop: insets.top + 14 }]}
        onLayout={(e) => setHeaderH(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
        <Image source={HERO} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
        <View style={styles.headerShade} pointerEvents="none" />
        <Text style={styles.headerTitle}>Market Items</Text>

        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={20} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onFocus={() => setCartOpen(false)}
              placeholder="Search rice, tomatoes, fish…"
              placeholderTextColor={colors.muted}
              style={styles.searchInput}
            />
          </View>
          <Pressable
            style={styles.noteBtn}
            onPress={() => {
              setCartOpen(false);
              flash("Write-your-list is coming soon");
            }}
            accessibilityLabel="Write or snap your shopping list">
            <Ionicons name="create-outline" size={24} color={colors.white} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ marginTop: 14 }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
          {categories.map((c) => (
            <Pressable key={c} onPress={() => pickCategory(c)} style={[styles.chip, cat === c && styles.chipOn]}>
              <Text style={[styles.chipText, cat === c && styles.chipTextOn]}>{c === "All" ? "All" : pretty(c)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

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
          visible.map((p) => <ProductItem key={p.id} product={p} open={openId === p.id} onToggle={toggle} onAdd={handleAdd} />)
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

        <CartPill onPress={() => setCartOpen(true)} />

        <Pressable style={styles.side} onPress={() => router.push("/orders")} accessibilityLabel="My orders">
          <Ionicons name="clipboard-outline" size={28} color={colors.purple} />
        </Pressable>
      </View>

      <CartSheet
        visible={cartOpen}
        onClose={() => setCartOpen(false)}
        topPassThrough={headerH}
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
  elevation: 8,
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.lavender },

  // header
  header: { paddingBottom: 18, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: "hidden", backgroundColor: colors.heroBg },
  headerShade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(26,8,52,0.45)" },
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
    zIndex: 120,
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
});