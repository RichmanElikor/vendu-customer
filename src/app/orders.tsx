import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Href, useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { BottomSheet } from "../components/BottomSheet";
import { colors, formatNaira, formatQty } from "../constants/vendu";
import { goHome } from "../navigation/flow";

type Status =
  | "PENDING_PAYMENT"
  | "PLACED"
  | "CONFIRMED"
  | "PREPARING"
  | "READY"
  | "PICKED_UP"
  | "DELIVERED"
  | "CANCELLED";

type OrderItem = {
  productId: string | null;
  unitId: string | null;
  name: string;
  imageUrl: string | null;
  unitLabel: string | null;
  unitDetail: string | null;
  quantity: number;
  unitPrice: number;
};

type Order = {
  id: string;
  status: Status;
  deliveryAddress: string;
  totalPrice: number;
  createdAt: string;
  etaMinutes: number | null;
  progress: number;
  market: string | null;
  rider: { name: string; phone: string | null } | null;
  items: OrderItem[];
  quoteId?: string | null; // set while the order is waiting for payment
  payBy?: string | null; // unpaid orders are cancelled after this time
};

const STATUS: Record<Status, { label: string; bg: string; fg: string }> = {
  PENDING_PAYMENT: { label: "Awaiting payment", bg: "#FFF4E0", fg: "#8A4B00" },
  PLACED: { label: "Waiting for vendor", bg: "#FEF3C7", fg: "#92400E" },
  CONFIRMED: { label: "Vendor packing", bg: "#EDE7FB", fg: "#3B1A78" },
  PREPARING: { label: "Being packed", bg: "#EDE7FB", fg: "#3B1A78" },
  READY: { label: "Ready for pickup", bg: "#EDE7FB", fg: "#3B1A78" },
  PICKED_UP: { label: "On the way", bg: "#6D28D9", fg: "#FFFFFF" },
  DELIVERED: { label: "Delivered", bg: "#DCFCE7", fg: "#166534" },
  CANCELLED: { label: "Cancelled", bg: "#FEE2E2", fg: "#991B1B" },
};

const FILTERS = [
  { key: "ALL", label: "All orders" },
  { key: "ACTIVE", label: "In progress" },
  { key: "DELIVERED", label: "Delivered" },
  { key: "CANCELLED", label: "Cancelled" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const isActive = (s: Status) => s !== "DELIVERED" && s !== "CANCELLED";

// "16 Nov, 11:00"
function stamp(iso: string) {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${hh}:${mm}`;
}

// "Rice, Fresh Catfish +1 more"
function titleOf(o: Order) {
  const names = Array.from(new Set(o.items.map((i) => i.name)));
  const more = names.length - 2;
  return names.slice(0, 2).join(", ") + (more > 0 ? ` +${more} more` : "");
}

function unitText(i: OrderItem) {
  if (!i.unitLabel) return "";
  return `${i.unitLabel}${i.unitDetail ? ` · ${i.unitDetail}` : ""} of `;
}

function clock(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function statusLine(o: Order) {
  if (o.status === "PENDING_PAYMENT") return o.payBy ? `Pay by ${clock(o.payBy)} or it will be cancelled` : "Not paid yet";
  if (o.status === "PLACED") return "Waiting for the vendor to confirm"; // older orders only
  if (o.status === "CONFIRMED") {
    // Paid orders start here: the vendor accepted at checkout and is packing now.
    return o.etaMinutes != null && o.etaMinutes > 0
      ? `Vendor is packing · arriving in about ${o.etaMinutes} min`
      : "Vendor is packing your items";
  }
  if (o.etaMinutes != null && o.etaMinutes > 0) return `Arriving in about ${o.etaMinutes} min`;
  return "";
}

function Thumb({ order }: { order: Order }) {
  const img = order.items.find((i) => i.imageUrl)?.imageUrl;
  if (img) return <Image source={{ uri: img }} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" transition={120} />;
  return (
    <View style={[styles.thumb, styles.thumbFallback]}>
      <Ionicons name="bag-handle-outline" size={26} color={colors.purple} />
    </View>
  );
}

function DateLine({ order }: { order: Order }) {
  const live = isActive(order.status);
  const tag = order.status === "DELIVERED" ? "" : STATUS[order.status]?.label ?? "";
  return (
    <Text style={styles.date}>
      {stamp(order.createdAt)}
      {tag ? (
        <Text style={{ color: live ? colors.purple : colors.muted, fontWeight: live ? "700" : "400" }}>
          {" · "}
          {tag}
        </Text>
      ) : null}
    </Text>
  );
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.chip}>
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

function OrderRow({ order, last, onOpen }: { order: Order; last: boolean; onOpen: () => void }) {
  const line = isActive(order.status) ? statusLine(order) : "";
  const price = order.status === "CANCELLED" ? 0 : order.totalPrice;
  return (
    <Pressable onPress={onOpen} style={[styles.row, !last && styles.rowLine]}>
      <Thumb order={order} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {titleOf(order)}
        </Text>
        <DateLine order={order} />
        {line ? <Text style={styles.eta}>{line}</Text> : null}
      </View>
      <Text style={styles.price}>{formatNaira(price, false)}</Text>
    </Pressable>
  );
}

function FeaturedCard({
  order,
  onOpen,
  onReorder,
  onRebook,
  onPay,
}: {
  order: Order;
  onOpen: () => void;
  onReorder: () => void;
  onRebook: () => void;
  onPay: () => void;
}) {
  const line = isActive(order.status) ? statusLine(order) : "";
  const price = order.status === "CANCELLED" ? 0 : order.totalPrice;
  return (
    <View style={styles.featured}>
      <Pressable onPress={onOpen}>
        <Image
          source={require("../assets/images/market-hero.jpg")}
          style={styles.banner}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
        <View style={styles.featuredBody}>
          <Thumb order={order} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle} numberOfLines={2}>
              {titleOf(order)}
            </Text>
            <DateLine order={order} />
            {line ? <Text style={styles.eta}>{line}</Text> : null}
          </View>
          <Text style={styles.price}>{formatNaira(price, false)}</Text>
        </View>
      </Pressable>
      {order.status === "PENDING_PAYMENT" ? (
        <View style={styles.chips}>
          <Pressable onPress={onPay} style={[styles.chip, styles.chipPay]}>
            <Text style={[styles.chipText, { color: colors.white }]}>Complete payment</Text>
          </Pressable>
          <Chip label="View" onPress={onOpen} />
        </View>
      ) : (
        <View style={styles.chips}>
          <Chip label="View" onPress={onOpen} />
          <Chip label="Re-Order" onPress={onReorder} />
          <Chip label="Rebook" onPress={onRebook} />
        </View>
      )}
    </View>
  );
}

function OrderDetails({
  order,
  onClose,
  onReorder,
  onPay,
}: {
  order: Order;
  onClose: () => void;
  onReorder: () => void;
  onPay: () => void;
}) {
  const st = STATUS[order.status] ?? STATUS.PLACED;
  const live = isActive(order.status);
  const line = live ? statusLine(order) : "";
  const pct = Math.round(Math.min(1, Math.max(0.03, order.progress)) * 100);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.sheetHead}>
        <View>
          <Text style={styles.sheetTitle}>Order details</Text>
          <Text style={styles.sheetSub}>
            #{order.id.slice(0, 8).toUpperCase()} · {stamp(order.createdAt)}
          </Text>
        </View>
        <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close">
          <Ionicons name="chevron-down" size={22} color={colors.purpleDark} />
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 16, gap: 12 }}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.pill, { backgroundColor: st.bg }]}>
          <Text style={[styles.pillText, { color: st.fg }]}>{st.label}</Text>
        </View>

        {live ? (
          <View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pct}%` }]} />
            </View>
            {line ? <Text style={styles.eta}>{line}</Text> : null}
          </View>
        ) : null}

        <View style={styles.block}>
          {order.items.map((i, idx) => (
            <View key={idx} style={styles.lineRow}>
              <Text style={[styles.lineText, { flex: 1 }]}>
                {formatQty(i.quantity)} × {unitText(i)}
                {i.name}
              </Text>
              <Text style={styles.lineText}>{formatNaira(i.unitPrice * i.quantity)}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.meta}>Delivering to: {order.deliveryAddress}</Text>
        {order.market ? <Text style={styles.meta}>Picked up from: {order.market}</Text> : null}
        {order.rider && live ? (
          <Text style={styles.meta}>
            Rider: {order.rider.name}
            {order.rider.phone ? ` · ${order.rider.phone}` : ""}
          </Text>
        ) : null}
      </ScrollView>

      <View style={styles.sheetFooter}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>{formatNaira(order.totalPrice)}</Text>
        </View>
        {order.status === "PENDING_PAYMENT" ? (
          <Pressable style={styles.bigBtn} onPress={onPay}>
            <Text style={styles.bigBtnText}>Complete payment</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.bigBtn} onPress={onReorder}>
            <Text style={styles.bigBtnText}>Re-Order</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export default function OrdersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { addItem, clearCart } = useCart();

  const [orders, setOrders] = useState<Order[]>([]);
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [menuOpen, setMenuOpen] = useState(false);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const hasActive = useRef(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (pull = false) => {
      if (!user) return;
      if (pull) setRefreshing(true);
      try {
        const data = await apiRequest("/orders?limit=50");
        const list: Order[] = Array.isArray(data) ? data : [];
        hasActive.current = list.some((o) => isActive(o.status));
        setOrders(list);
        setState("ready");
      } catch {
        // If we already have orders on screen, keep showing them.
        setState((prev) => (prev === "ready" ? prev : "error"));
      } finally {
        setRefreshing(false);
      }
    },
    [user]
  );

  // Load when the screen opens, and refresh every 15s while an order is in progress.
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(() => {
        if (hasActive.current) load();
      }, 15000);
      return () => clearInterval(t);
    }, [load])
  );

  function flash(msg: string) {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 2500);
  }

  function openSheet(id: string) {
    setSheetId(id);
    setSheetOpen(true);
  }

  // Re-Order: refill the cart with this order's items.
  // Rebook: same, but go straight to checkout.
  function reorder(order: Order, goCheckout = false) {
    const usable = order.items.filter((i) => i.unitId && i.productId);
    if (usable.length === 0) {
      flash("Those items can't be re-ordered right now");
      return;
    }
    clearCart();
    usable.forEach((i) =>
      addItem(
        {
          unitId: i.unitId as string,
          productId: i.productId as string,
          name: i.name,
          unitLabel: i.unitLabel ?? "Unit",
          unitDetail: i.unitDetail,
          price: i.unitPrice, // estimate only; the server confirms the real price
        },
        i.quantity
      )
    );
    setSheetOpen(false);
    if (goCheckout) {
      // Order page underneath, so swiping back from checkout lands on it.
      router.replace("/order");
      router.push("/checkout");
    } else {
      router.replace({ pathname: "/order", params: { cart: String(Date.now()) } });
    }
  }

  // An order that wasn't paid yet: open the payment screen for it.
  function payFor(order: Order) {
    if (!order.quoteId) {
      flash("This order can't be paid any more. Please check out again.");
      return;
    }
    setSheetOpen(false);
    router.push({ pathname: "/payment", params: { quoteId: order.quoteId } } as unknown as Href);
  }

  const visible = orders.filter((o) =>
    filter === "ALL" ? true : filter === "ACTIVE" ? isActive(o.status) : o.status === filter
  );
  const [first, ...rest] = visible;
  const shown = sheetId ? orders.find((o) => o.id === sheetId) ?? null : null;

  function body() {
    if (!user) {
      return (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>Log in to see your orders</Text>
          <Pressable style={styles.btn} onPress={() => router.push("/login")}>
            <Text style={styles.btnText}>Log in</Text>
          </Pressable>
        </View>
      );
    }
    if (state === "loading") {
      return <ActivityIndicator color={colors.purple} style={{ marginTop: 40 }} />;
    }
    if (state === "error") {
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>Couldn't load your orders.</Text>
          <Pressable onPress={() => load(true)}>
            <Text style={styles.retry}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    if (orders.length === 0) {
      return (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>No orders yet</Text>
          <Text style={styles.muted}>Your orders will show up here.</Text>
          <Pressable style={styles.btn} onPress={() => router.replace("/order")}>
            <Text style={styles.btnText}>Start shopping</Text>
          </Pressable>
        </View>
      );
    }
    if (visible.length === 0) {
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>No orders match this filter.</Text>
          <Pressable onPress={() => setFilter("ALL")}>
            <Text style={styles.retry}>Show all orders</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <>
        <FeaturedCard
          order={first}
          onOpen={() => openSheet(first.id)}
          onReorder={() => reorder(first)}
          onRebook={() => reorder(first, true)}
          onPay={() => payFor(first)}
        />
        <View style={{ marginTop: 4 }}>
          {rest.map((o, idx) => (
            <OrderRow key={o.id} order={o} last={idx === rest.length - 1} onOpen={() => openSheet(o.id)} />
          ))}
        </View>
      </>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
          <Pressable
            style={styles.filterBtn}
            onPress={() => setMenuOpen((v) => !v)}
            accessibilityLabel="Filter orders">
            <Ionicons name="options-outline" size={20} color={colors.ink} />
            {filter !== "ALL" ? <View style={styles.dot} /> : null}
          </Pressable>
        </View>
        <Text style={styles.title}>Activity</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 140 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.purple} />
        }>
        {body()}
      </ScrollView>

      {/* Filter menu */}
      {menuOpen ? (
        <>
          <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)} />
          <View style={[styles.menu, { top: insets.top + 56 }]}>
            {FILTERS.map((f) => (
              <Pressable
                key={f.key}
                style={styles.menuRow}
                onPress={() => {
                  setFilter(f.key);
                  setMenuOpen(false);
                }}>
                <Text style={[styles.menuText, filter === f.key && { color: colors.purple, fontWeight: "800" }]}>
                  {f.label}
                </Text>
                {filter === f.key ? <Ionicons name="checkmark" size={18} color={colors.purple} /> : null}
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {notice ? (
        <View style={[styles.notice, { bottom: Math.max(insets.bottom, 12) + 90 }]} pointerEvents="none">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      {/* Bottom bar: home · Order now · orders (current page) */}
      <View pointerEvents="box-none" style={[styles.bar, { bottom: Math.max(insets.bottom, 12) + 4 }]}>
        <Pressable style={styles.side} onPress={() => goHome(router)} accessibilityLabel="Home">
          <Ionicons name="home-outline" size={28} color={colors.purple} />
        </Pressable>
        <Pressable style={styles.orderPill} onPress={() => router.replace("/order")}>
          <Text style={styles.orderPillText}>Order now</Text>
        </Pressable>
        <View style={[styles.side, styles.sideActive]}>
          <Ionicons name="clipboard-outline" size={28} color={colors.purple} />
        </View>
      </View>

      <BottomSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} ratio={0.8}>
        {shown ? (
          <OrderDetails
            order={shown}
            onClose={() => setSheetOpen(false)}
            onReorder={() => reorder(shown)}
            onPay={() => payFor(shown)}
          />
        ) : null}
      </BottomSheet>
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
  screen: { flex: 1, backgroundColor: colors.white },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  filterBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F1F3",
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { position: "absolute", top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.purple },
  title: { fontSize: 28, fontWeight: "800", color: colors.ink, marginTop: 6 },

  // featured card
  featured: { borderWidth: 1, borderColor: colors.line, borderRadius: 24, overflow: "hidden", backgroundColor: colors.white },
  banner: { width: "100%", height: 140 },
  featuredBody: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14 },
  chips: { flexDirection: "row", gap: 8, paddingHorizontal: 14, paddingBottom: 14 },
  chip: { height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: "#EFEFF1", alignItems: "center", justifyContent: "center" },
  chipText: { fontSize: 13, fontWeight: "800", color: colors.ink },
  chipPay: { backgroundColor: colors.purple },

  // list rows
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 16 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: "#DDDDE3" },
  thumb: { width: 60, height: 60, borderRadius: 14 },
  thumbFallback: { backgroundColor: "#F1F1F3", alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 16, fontWeight: "600", color: colors.ink, lineHeight: 22 },
  date: { fontSize: 14, color: colors.muted, marginTop: 4 },
  eta: { fontSize: 13, color: colors.purple, fontWeight: "700", marginTop: 4 },
  price: { fontSize: 16, fontWeight: "600", color: "#4B4B57", marginTop: 1 },

  // filter menu
  menuBackdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 40 },
  menu: {
    position: "absolute",
    right: 16,
    zIndex: 50,
    width: 190,
    backgroundColor: colors.white,
    borderRadius: 16,
    paddingVertical: 6,
    ...shadow,
  },
  menuRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, height: 44 },
  menuText: { fontSize: 15, color: colors.ink },

  // details sheet
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  sheetTitle: { fontSize: 22, fontWeight: "800", color: colors.ink },
  sheetSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  closeBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  pill: { alignSelf: "flex-start", paddingHorizontal: 12, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  pillText: { fontSize: 12, fontWeight: "800" },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.lavender, overflow: "hidden" },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.purple },
  block: { gap: 8, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  lineRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  lineText: { fontSize: 14, color: colors.ink },
  meta: { fontSize: 13, color: colors.muted },
  sheetFooter: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 12 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  totalLabel: { fontSize: 15, fontWeight: "800", color: colors.ink },
  totalValue: { fontSize: 17, fontWeight: "800", color: colors.ink },
  bigBtn: { height: 56, borderRadius: 28, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center" },
  bigBtnText: { color: colors.white, fontWeight: "800", fontSize: 16 },

  // states
  center: { alignItems: "center", marginTop: 60, gap: 10 },
  centerTitle: { fontSize: 18, fontWeight: "800", color: colors.ink },
  muted: { color: colors.muted, fontSize: 15 },
  retry: { color: colors.purple, fontWeight: "800", fontSize: 15 },
  btn: { marginTop: 8, height: 48, paddingHorizontal: 28, borderRadius: 24, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center" },
  btnText: { color: colors.white, fontWeight: "800", fontSize: 15 },

  notice: { position: "absolute", alignSelf: "center", backgroundColor: colors.ink, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, zIndex: 60 },
  noticeText: { color: colors.white, fontSize: 14, fontWeight: "600" },

  // bottom bar
  bar: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 14, zIndex: 30 },
  side: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", ...shadow },
  sideActive: { backgroundColor: colors.lavender, borderWidth: 0 },
  orderPill: { minWidth: 190, height: 60, borderRadius: 30, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, ...shadow },
  orderPillText: { color: colors.white, fontSize: 18, fontWeight: "800" },
});