import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Animated, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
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
type OrderItem = {
  id: string;
  quantity: number;
  unitPrice: string | number;
  vendorListing?: { product?: { name: string; description?: string | null; imageUrl?: string | null } };
};
type ActiveOrder = {
  id: string;
  status: string;
  items: OrderItem[];
  market?: { name: string; latitude: number; longitude: number } | null;
  rider?: { user?: { name: string; phone?: string | null } } | null;
};

const DEFAULT_COPY = {
  tagline: "Fresh from Port Harcourt's markets",
  headline: "Shop it. Chill.\nWe deliver.",
  chip: null as string | null,
};

function heroCopy(order: ActiveOrder | null) {
  if (!order) return DEFAULT_COPY;
  switch (order.status) {
    case "PLACED":
      return { tagline: "We're lining up your order", headline: "Waiting for\nthe vendor", chip: "Finding vendor" };
    case "CONFIRMED":
      return { tagline: "Your vendor accepted", headline: "Getting your\norder ready", chip: "Confirmed" };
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

const STEPS = ["Confirmed", "Packed", "On the way", "Delivered"];

function stepsDone(status: string) {
  const map: Record<string, number> = { PLACED: 0, CONFIRMED: 1, PREPARING: 1, READY: 2, PICKED_UP: 3, DELIVERED: 4 };
  return map[status] ?? 0;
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

function Thumb({ name, imageUrl }: { name: string; imageUrl?: string | null }) {
  if (imageUrl)
    return <Image source={{ uri: imageUrl }} style={[styles.thumb, styles.thumbFallback]} contentFit="cover" cachePolicy="memory-disk" transition={120} />;
  return (
    <View style={[styles.thumb, styles.thumbFallback]}>
      <Text style={styles.thumbInitial}>{name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

function ItemRow({
  name,
  sub,
  price,
  imageUrl,
  last,
  onPress,
}: {
  name: string;
  sub: string;
  price: number | string;
  imageUrl?: string | null;
  last: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.row, !last && styles.rowDivider]}>
      <Thumb name={name} imageUrl={imageUrl} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <Text style={styles.rowPrice}>{formatNaira(price)}</Text>
    </Pressable>
  );
}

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

function RiderCard({ order }: { order: ActiveOrder }) {
  const rider = order.rider?.user;
  const done = stepsDone(order.status);
  return (
    <View style={styles.riderCard}>
      <View style={styles.riderTop}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{rider ? rider.name.charAt(0).toUpperCase() : "?"}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.riderName}>{rider ? rider.name : "Finding a rider…"}</Text>
          <Text style={styles.riderSub}>{rider ? "Your rider" : "We'll show them here"}</Text>
        </View>
        {rider?.phone ? (
          <Pressable style={styles.callBtn} onPress={() => Linking.openURL(`tel:${rider.phone}`)} accessibilityLabel="Call rider">
            <Ionicons name="call-outline" size={22} color="#fff" />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.stepsRow}>
        {STEPS.map((label, i) => (
          <View key={label} style={{ flex: 1 }}>
            <View style={[styles.stepBar, i < done && styles.stepBarOn]} />
            <Text style={[styles.stepLabel, i === done - 1 && styles.stepLabelOn]}>{label}</Text>
          </View>
        ))}
      </View>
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
        return;
      }
      let cancelled = false;
      async function load() {
        try {
          const orders = await apiRequest("/orders");
          const active = Array.isArray(orders)
            ? orders.find((o: ActiveOrder) => !["DELIVERED", "CANCELLED"].includes(o.status))
            : null;
          if (!cancelled) setActiveOrder(active ?? null);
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
  const orderMarket = activeOrder?.market
    ? [{ id: "order-market", name: activeOrder.market.name, latitude: activeOrder.market.latitude, longitude: activeOrder.market.longitude }]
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
        {activeOrder ? (
          <View>
            <RiderCard order={activeOrder} />
            <SectionHeader title="In this delivery" />
            {activeOrder.items.map((item, i) => (
              <ItemRow
                key={item.id}
                name={item.vendorListing?.product?.name ?? "Item"}
                sub={`Qty ${item.quantity}`}
                price={Number(item.unitPrice) * item.quantity}
                imageUrl={item.vendorListing?.product?.imageUrl}
                last={i === activeOrder.items.length - 1}
              />
            ))}
            <View style={{ height: 8 }} />
          </View>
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

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  thumb: { width: 50, height: 50, borderRadius: 25 },
  thumbFallback: { backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  thumbInitial: { fontSize: 20, fontWeight: "800", color: colors.purple },
  rowName: { fontSize: 16, fontWeight: "700", color: colors.ink },
  rowSub: { fontSize: 13, color: colors.muted, marginTop: 1 },
  rowPrice: { fontSize: 15, fontWeight: "800", color: colors.ink },

  riderCard: { backgroundColor: colors.lavender, borderRadius: 24, padding: 16 },
  riderTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.purpleDark, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontSize: 20, fontWeight: "800" },
  riderName: { fontSize: 17, fontWeight: "800", color: colors.ink },
  riderSub: { fontSize: 13, color: colors.muted },
  callBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center" },
  stepsRow: { flexDirection: "row", gap: 8, marginTop: 16 },
  stepBar: { height: 6, borderRadius: 3, backgroundColor: "#D9CCF0", marginBottom: 8 },
  stepBarOn: { backgroundColor: colors.purple },
  stepLabel: { fontSize: 12, color: colors.muted },
  stepLabelOn: { color: colors.ink, fontWeight: "800" },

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