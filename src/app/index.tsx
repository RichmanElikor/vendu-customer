import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Href, Redirect, useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../context/LocationContext";
import { useCart } from "../context/CartContext";
import { apiRequest } from "../api/client";
import { colors, formatNaira, formatQty } from "../constants/vendu";
import { Product, Unit, loadCatalog, peekCatalog } from "../api/catalog";
import { ProductItem } from "../components/products/ProductItem";
import Hero, { useHeroMetrics } from "../components/home/Hero";
import FloatingNav from "../components/FloatingNav";

type Market = { id: string; name: string; latitude: number; longitude: number; distanceKm: number | null };
// The customer's orders, as GET /orders returns them (see orderView.js on the backend).
// Home only needs the status (hero text) and the market (route on the map).
type ActiveOrder = {
  id: string;
  status: string;
  market: string | null;
  marketLocation: { latitude: number; longitude: number } | null;
  quoteId?: string | null; // only while waiting for payment
};

// Paid and on its way: the hero shows its status and the map its route.
const IN_PROGRESS = ["PLACED", "CONFIRMED", "PREPARING", "READY", "PICKED_UP"];

const DEFAULT_COPY = {
  tagline: "Fresh from Port Harcourt's markets",
  headline: "Shop it. Chill.\nWe deliver.",
  chip: null as string | null,
};

function heroCopy(order: ActiveOrder | null) {
  if (!order) return DEFAULT_COPY;
  switch (order.status) {
    case "PLACED":
      return { tagline: "Paid. Your rider is heading to the market", headline: "Waiting for\nthe vendor", chip: "Waiting for vendor" };
    case "CONFIRMED":
      // Paid orders start here: the vendor accepted at checkout and starts packing now.
      return { tagline: "Paid. Your rider is heading to the market", headline: "Vendor is\npacking your order", chip: "Vendor packing" };
    case "PREPARING":
      return { tagline: "Your vendor is packing", headline: "Almost\nready", chip: "Packing" };
    case "READY":
      return { tagline: "Your order is packed", headline: "Rider is\ncollecting it", chip: "Ready" };
    case "PICKED_UP":
      return { tagline: "Your order is on the way", headline: "Arriving\nsoon", chip: "On the way" };
    default:
      return DEFAULT_COPY;
  }
}

const BUNDLES = [
  { id: "egusi", title: "Pot of Egusi Soup", feeds: 4, total: 15000, extra: 5, bg: colors.lavender, ink: colors.purpleDark, accent: colors.purple },
  { id: "pepper", title: "Pepper Soup", feeds: 4, total: 10000, extra: 4, bg: colors.green50, ink: colors.greenInk, accent: colors.greenInk },
];

const HOW_IT_WORKS = [
  { n: 1, title: "Pick what you need", sub: "Browse fresh picks or a budget bundle." },
  { n: 2, title: "We confirm the price", sub: "A quick check, so you never overpay." },
  { n: 3, title: "A rider brings it", sub: "Follow your order to your door." },
];

function SectionHeader({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSub}>{subtitle}</Text> : null}
      </View>
      {action ? (
        <Pressable onPress={onAction}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const { deliveryAddress, isLoading: locationLoading } = useLocation();
  const router = useRouter();
  const { heroMax } = useHeroMetrics();
  const insets = useSafeAreaInsets();
  const { addItem } = useCart();

  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<any>(null);

  // Products come from the shared catalog, so they show instantly when we've loaded them before.
  const [feed, setFeed] = useState<Product[]>(() => peekCatalog() ?? []);
  const [feedState, setFeedState] = useState<"loading" | "ready" | "error">(() => (peekCatalog() ? "ready" : "loading"));
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);
  const [unpaidOrder, setUnpaidOrder] = useState<ActiveOrder | null>(null);

  const hasAddress = !!deliveryAddress;
  const lat = deliveryAddress?.latitude;
  const lng = deliveryAddress?.longitude;

  useEffect(() => {
    if (!hasAddress) return;
    let cancelled = false;
    if (!peekCatalog()) setFeedState("loading");
    loadCatalog()
      .then((products) => {
        if (cancelled) return;
        setFeed(products);
        setFeedState("ready");
      })
      .catch(() => {
        if (!cancelled && !peekCatalog()) setFeedState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [hasAddress, retryKey]);

  useEffect(() => {
    if (!hasAddress) return;
    let cancelled = false;
    (async () => {
      try {
        const query = lat != null && lng != null ? `?lat=${lat}&lng=${lng}` : "";
        const result = await apiRequest(`/markets${query}`);
        if (!cancelled && Array.isArray(result)) setMarkets(result);
      } catch {
        if (!cancelled) setMarkets([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hasAddress, lat, lng]);

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        setActiveOrder(null);
        setUnpaidOrder(null);
        return;
      }
      let cancelled = false;
      async function load() {
        try {
          const orders: ActiveOrder[] = await apiRequest("/orders?limit=20");
          const list = Array.isArray(orders) ? orders : [];
          if (cancelled) return;
          setActiveOrder(list.find((o) => IN_PROGRESS.includes(o.status)) ?? null);
          setUnpaidOrder(list.find((o) => o.status === "PENDING_PAYMENT" && o.quoteId) ?? null);
        } catch {
          // keep whatever we showed last
        }
      }
      load();
      const timer = setInterval(load, 15000);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }, [user])
  );

  const toggle = useCallback((id: string) => setOpenId((cur) => (cur === id ? null : id)), []);

  const handleAdd = useCallback(
    (product: Product, unit: Unit, qty: number) => {
      addItem(
        { unitId: unit.id, productId: product.id, name: product.name, unitLabel: unit.label, unitDetail: unit.detail ?? undefined, price: unit.price },
        qty
      );
      setOpenId(null);
      setNotice(`Added ${formatQty(qty)} × ${unit.label} of ${product.name}`);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      noticeTimer.current = setTimeout(() => setNotice(""), 2500);
    },
    [addItem]
  );

  if (locationLoading) return null;
  if (!deliveryAddress) return <Redirect href="/address" />;

  const copy = heroCopy(activeOrder);
  const customer = lat != null && lng != null ? { latitude: lat, longitude: lng } : null;
  const orderMarket = activeOrder?.marketLocation
    ? [
        {
          id: "order-market",
          name: activeOrder.market ?? "Market",
          latitude: activeOrder.marketLocation.latitude,
          longitude: activeOrder.marketLocation.longitude,
        },
      ]
    : null;
  const mapMarkets = orderMarket ?? markets.slice(0, 3);

  function scrollToTop() {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  function onProfilePress() {
    if (!user) {
      router.push("/login");
      return;
    }
    Alert.alert(user.name || "Account", user.email, [
      { text: "Log out", style: "destructive", onPress: logout },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: heroMax + 24, paddingHorizontal: 22, paddingBottom: 170 }}>
        {/* An order that was started but not paid: finish paying it. */}
        {unpaidOrder ? (
          <Pressable
            style={styles.unpaid}
            onPress={() => router.push({ pathname: "/payment", params: { quoteId: unpaidOrder.quoteId } } as unknown as Href)}>
            <Ionicons name="card-outline" size={22} color="#8A4B00" />
            <View style={{ flex: 1 }}>
              <Text style={styles.unpaidTitle}>Your order isn't paid yet</Text>
              <Text style={styles.unpaidSub}>Tap to complete payment before it's cancelled</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#8A4B00" />
          </Pressable>
        ) : null}

        <SectionHeader title="Fresh picks for you" action="See all" onAction={() => router.push("/order")} />
        {feedState === "loading" ? (
          <Text style={styles.note}>Loading fresh picks…</Text>
        ) : feedState === "error" ? (
          <View>
            <Text style={styles.note}>We couldn't load the items. Check your connection.</Text>
            <Pressable onPress={() => setRetryKey((k) => k + 1)}>
              <Text style={[styles.sectionAction, { marginTop: 8 }]}>Try again</Text>
            </Pressable>
          </View>
        ) : feed.length === 0 ? (
          <Text style={styles.note}>No items are available yet. Check back soon.</Text>
        ) : (
          <View style={{ gap: 10 }}>
            {feed.slice(0, 6).map((p) => (
              <ProductItem key={p.id} product={p} open={openId === p.id} onToggle={toggle} onAdd={handleAdd} />
            ))}
          </View>
        )}

        <SectionHeader title="Budget suggestions" subtitle="Cook well, spend less" action="See all" onAction={() => router.push("/order")} />
        <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -22 }} contentContainerStyle={{ paddingHorizontal: 22, gap: 14 }}>
          {BUNDLES.map((b) => (
            <View key={b.id} style={[styles.bundle, { backgroundColor: b.bg }]}>
              <Text style={[styles.bundleTitle, { color: b.ink }]}>{b.title}</Text>
              <Text style={styles.bundleSub}>Feeds {b.feeds} · estimated total</Text>
              <Text style={[styles.bundleTotal, { color: b.ink }]}>{formatNaira(b.total, false)}</Text>
              <View style={styles.bundleBottom}>
                <View style={styles.avatars}>
                  {["leaf-outline", "nutrition-outline", "fish-outline"].map((icon, i) => (
                    <View key={icon} style={[styles.miniAvatar, { marginLeft: i === 0 ? 0 : -12 }]}>
                      <Ionicons name={icon as any} size={18} color={b.accent} />
                    </View>
                  ))}
                </View>
                <Text style={[styles.bundleExtra, { color: b.accent }]}>+{b.extra} items</Text>
                <Pressable style={[styles.bundleArrow, { backgroundColor: b.ink }]} onPress={() => router.push("/order")} accessibilityLabel={`Open ${b.title}`}>
                  <Ionicons name="arrow-forward" size={22} color="#fff" />
                </Pressable>
              </View>
            </View>
          ))}
        </Animated.ScrollView>

        <SectionHeader title="How Vendu works" />
        {HOW_IT_WORKS.map((step) => (
          <View key={step.n} style={styles.step}>
            <View style={styles.stepCircle}>
              <Text style={styles.stepNum}>{step.n}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>{step.title}</Text>
              <Text style={styles.stepSub}>{step.sub}</Text>
            </View>
          </View>
        ))}
      </Animated.ScrollView>

      <Hero
        scrollY={scrollY}
        address={deliveryAddress.address}
        markets={mapMarkets}
        customer={customer}
        showRoute={!!orderMarket}
        tagline={copy.tagline}
        headline={copy.headline}
        statusChip={copy.chip}
        onAddressPress={() => router.push("/address")}
        onBellPress={() => Alert.alert("Notifications", "You're all caught up.")}
        onProfilePress={onProfilePress}
        onLocatePress={() => router.push("/address")}
        onExpandPress={scrollToTop}
      />

      {notice ? (
        <View style={[styles.notice, { bottom: Math.max(insets.bottom, 12) + 90 }]} pointerEvents="none">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      <FloatingNav onHomePress={scrollToTop} />
    </View>
  );
}

const styles = StyleSheet.create({
  unpaid: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFF4E0",
    borderRadius: 18,
    padding: 14,
    marginBottom: 16,
  },
  unpaidTitle: { fontSize: 15, fontWeight: "800", color: "#8A4B00" },
  unpaidSub: { fontSize: 13, color: "#8A4B00", marginTop: 2 },
  screen: { flex: 1, backgroundColor: "#fff" },
  sectionHeader: { flexDirection: "row", alignItems: "flex-start", marginTop: 22, marginBottom: 8 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: colors.ink },
  sectionSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  sectionAction: { fontSize: 14, fontWeight: "700", color: colors.purple, marginTop: 4 },
  note: { fontSize: 14, color: colors.muted, paddingVertical: 10 },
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

  bundle: { width: 240, borderRadius: 24, padding: 18 },
  bundleTitle: { fontSize: 17, fontWeight: "800" },
  bundleSub: { fontSize: 13, color: colors.muted, marginTop: 3 },
  bundleTotal: { fontSize: 28, fontWeight: "800", marginTop: 4, marginBottom: 16 },
  bundleBottom: { flexDirection: "row", alignItems: "center", gap: 8 },
  avatars: { flexDirection: "row" },
  miniAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  bundleExtra: { flex: 1, fontSize: 13, fontWeight: "700" },
  bundleArrow: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },

  step: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  stepCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  stepNum: { fontSize: 17, fontWeight: "800", color: colors.purple },
  stepTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  stepSub: { fontSize: 13, color: colors.muted, marginTop: 1 },
});