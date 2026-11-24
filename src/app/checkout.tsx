import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  ImageBackground,
  LayoutChangeEvent,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Redirect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../context/LocationContext";
import { colors, formatNaira } from "../constants/vendu";
import {
  Market,
  NoVendorError,
  VendorQuote,
  fetchMarkets,
  fetchVendorQuote,
} from "../api/checkoutQuote";
import { PriceCompareSheet } from "../components/checkout/PriceCompareSheet";
import { VendorMessageSheet } from "../components/checkout/VendorMessageSheet";
import { MarketPickerSheet } from "../components/checkout/MarketPickerSheet";

const BG = require("../assets/images/market-hero.jpg");
const OVERLAY = "rgba(28, 10, 44, 0.55)"; // darkens the market photo behind the card
const NOTCH = 16; // radius of the ticket cut-outs on the card edges
const CARD_PAD_TOP = 22;
const GAP = 18; // space above and below each dashed line

type Layout = { x: number; y: number; width: number; height: number };

// ---------- Small pieces ----------

// A bar with a segment sliding across it, shown while we look for a vendor.
function SearchingBar({ style, segment = 0.35 }: { style?: object; segment?: number }) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(x, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: false })
    );
    loop.start();
    return () => loop.stop();
  }, [x]);

  const seg = width * segment;
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [-seg, width] });

  return (
    <View style={[styles.track, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? <Animated.View style={[styles.trackFill, { width: seg, transform: [{ translateX }] }]} /> : null}
    </View>
  );
}

// A round cut-out on the card's edge. It shows the same photo as the screen
// behind it, lined up exactly, so it looks like a real hole in the ticket.
function Notch({
  side,
  centerY,
  card,
  screen,
}: {
  side: "left" | "right";
  centerY: number;
  card: Layout;
  screen: { width: number; height: number };
}) {
  const left = side === "left" ? -NOTCH : card.width - NOTCH;
  const top = centerY - NOTCH;
  return (
    <View pointerEvents="none" style={[styles.notch, { left, top }]}>
      <Image
        source={BG}
        resizeMode="cover"
        style={{ position: "absolute", left: -(card.x + left), top: -(card.y + top), width: screen.width, height: screen.height }}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: OVERLAY }]} />
    </View>
  );
}

// Dashed line across the card. Drawn as small bars because dashed borders on a
// single side don't render reliably on Android and iOS.
function Dashes() {
  const [width, setWidth] = useState(0);
  const count = Math.floor(width / 9);
  return (
    <View style={styles.divider} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.dash} />
      ))}
    </View>
  );
}

function RoundIcon({ name, onPress, label }: { name: any; onPress: () => void; label: string }) {
  return (
    <Pressable style={styles.roundIcon} onPress={onPress} accessibilityLabel={label} hitSlop={6}>
      <Ionicons name={name} size={17} color={colors.purple} />
    </Pressable>
  );
}

// ---------- Screen ----------

export default function CheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { deliveryAddress } = useLocation();
  const { items, total: estimateTotal, count } = useCart();

  const [quote, setQuote] = useState<VendorQuote | null>(null);
  const [searching, setSearching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [market, setMarket] = useState<{ id: string; name: string } | null>(null); // set when picked by the customer
  const [skipped, setSkipped] = useState<string[]>([]); // vendors passed over with Reload
  const [note, setNote] = useState("");

  const [compareOpen, setCompareOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [marketsLoading, setMarketsLoading] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function flash(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  // Layout numbers for the ticket cut-outs
  const [screen, setScreen] = useState({ width: 0, height: 0 });
  const [area, setArea] = useState({ x: 0, y: 0 }); // where the card's container starts on screen
  const [cardBox, setCardBox] = useState<Layout | null>(null);
  const card = cardBox ? { ...cardBox, x: area.x + cardBox.x, y: area.y + cardBox.y } : null;
  // Heights of the top and middle sections. The cut-outs sit on the dashed lines
  // between them, so they move whenever a section grows (e.g. a note is added).
  const [topH, setTopH] = useState(0);
  const [midH, setMidH] = useState(0);
  const dividers =
    topH > 0 && midH > 0
      ? [CARD_PAD_TOP + topH + GAP, CARD_PAD_TOP + topH + GAP * 2 + 1 + midH + GAP]
      : [];

  const lat = deliveryAddress?.latitude;
  const lng = deliveryAddress?.longitude;

  // Only the latest search may update the screen (Reload can be tapped quickly).
  const searchId = useRef(0);

  const search = useCallback(
    async (opts: { marketId: string | null; skip: string[]; fallback?: VendorQuote | null }) => {
      const id = ++searchId.current;
      setSearching(true);
      setError(null);
      setQuote(null);
      try {
        const result = await fetchVendorQuote({
          items: items.map((i) => ({ unitId: i.unitId, quantity: i.quantity, estimate: i.price })),
          latitude: lat,
          longitude: lng,
          marketId: opts.marketId,
          excludeVendorIds: opts.skip,
        });
        if (id !== searchId.current) return;
        setQuote(result);
        setSkipped(opts.skip);
      } catch (err: any) {
        if (id !== searchId.current) return;
        if (err instanceof NoVendorError && opts.fallback) {
          // Reload found nobody new: keep the vendor we already had.
          setQuote(opts.fallback);
          flash(`${err.message}. Keeping ${opts.fallback.vendor.name}.`);
        } else {
          setError(err?.message || "We couldn't find a vendor right now");
        }
      } finally {
        if (id === searchId.current) setSearching(false);
      }
    },
    // items are read at search time; a cart change while here isn't possible
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lat, lng]
  );

  // First search, and again whenever the delivery address changes.
  useEffect(() => {
    if (items.length === 0) return;
    setMarket(null);
    search({ marketId: null, skip: [] });
  }, [search]);

  if (items.length === 0) return <Redirect href="/order" />;

  const marketName = quote?.market.name ?? market?.name ?? null;
  const grandTotal = quote ? quote.vendorTotal + quote.riderFee : null;

  function reload() {
    if (searching) return;
    if (!quote) {
      search({ marketId: market?.id ?? null, skip: skipped });
      return;
    }
    search({ marketId: quote.market.id, skip: [...skipped, quote.vendor.id], fallback: quote });
  }

  async function openMarketPicker() {
    setMarketOpen(true);
    setMarketsLoading(true);
    setMarkets(await fetchMarkets(lat, lng));
    setMarketsLoading(false);
  }

  function pickMarket(m: Market) {
    setMarketOpen(false);
    if (m.id === quote?.market.id) return;
    setMarket({ id: m.id, name: m.name });
    search({ marketId: m.id, skip: [] });
  }

  function callVendor() {
    if (!quote?.vendor.phone) {
      flash("Calling vendors will work once vendors are onboarded");
      return;
    }
    Linking.openURL(`tel:${quote.vendor.phone}`);
  }

  function sendNote(text: string) {
    setNote(text);
    setMessageOpen(false);
    flash(`Message saved for ${quote?.vendor.name ?? "the vendor"}`);
  }

  function goToPayment() {
    if (!quote) return;
    // Paying needs a verified customer: phone sign-in first, then back here.
    if (!user) {
      router.push("/login");
      return;
    }
    flash("Payment is the next screen we build");
  }

  const vendorReady = !!quote && !searching;

  return (
    <ImageBackground
      source={BG}
      resizeMode="cover"
      style={styles.screen}
      onLayout={(e) => setScreen({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: OVERLAY }]} />

      {/* Top bar: close · market → delivery address · edit address */}
      <View style={[styles.topBar, { marginTop: insets.top + 10 }]}>
        <Pressable onPress={() => router.back()} accessibilityLabel="Close checkout" hitSlop={8} style={styles.topIcon}>
          <Ionicons name="close" size={26} color={colors.ink} />
        </Pressable>

        <Pressable
          style={styles.marketLink}
          onPress={() => setCompareOpen(true)}
          accessibilityLabel="See your cart with the vendor's prices">
          <Text style={styles.marketText} numberOfLines={1}>
            {marketName ? marketName.toUpperCase() : "FINDING MARKET…"}
          </Text>
        </Pressable>

        <Ionicons name="arrow-forward" size={20} color={colors.ink} />

        <Text style={styles.addressText} numberOfLines={1}>
          {deliveryAddress?.address ?? "Set an address"}
        </Text>

        <Pressable onPress={() => router.push("/address")} accessibilityLabel="Change delivery address" hitSlop={8} style={styles.topIcon}>
          <Ionicons name="pencil" size={22} color={colors.ink} />
        </Pressable>
      </View>

      {/* The ticket card */}
      <View
        style={styles.center}
        pointerEvents="box-none"
        onLayout={(e) => setArea({ x: e.nativeEvent.layout.x, y: e.nativeEvent.layout.y })}>
        <View style={styles.card} onLayout={(e) => setCardBox(e.nativeEvent.layout)}>
          <View onLayout={(e) => setTopH(e.nativeEvent.layout.height)}>
            <View style={styles.bagWrap}>
              <View style={styles.bag}>
                <Ionicons name="bag-check" size={36} color={colors.purple} />
              </View>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{count}</Text>
              </View>
            </View>

            <Text style={styles.caption}>Total with Vendor's Price</Text>

            {grandTotal != null && !searching ? (
              <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
                {formatNaira(grandTotal)}
              </Text>
            ) : (
              <View style={styles.totalLoading}>
                <SearchingBar style={{ width: 190 }} />
              </View>
            )}

            <Text style={styles.estimate}>Vendu estimate {formatNaira(estimateTotal)}</Text>
          </View>

          <Dashes />

          <View onLayout={(e) => setMidH(e.nativeEvent.layout.height)}>
            <Text style={styles.details}>Details</Text>

            <Text style={styles.label}>Market</Text>
            <View style={styles.rowStart}>
              <Text style={styles.value} numberOfLines={1}>
                {marketName ?? "Finding the nearest market…"}
              </Text>
              <RoundIcon name="pencil" onPress={openMarketPicker} label="Choose another market" />
            </View>

            <Text style={styles.label}>Delivery fee</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.value}>Rider fee</Text>
              <Text style={styles.value}>{quote ? formatNaira(quote.riderFee) : "—"}</Text>
            </View>

            <View style={styles.rowBetween}>
              <Text style={styles.label}>Vendor</Text>
              {vendorReady ? <Text style={styles.label}>Vendor price</Text> : null}
            </View>

            {vendorReady ? (
              <>
                <View style={styles.rowBetween}>
                  <View style={[styles.rowStart, { flex: 1 }]}>
                    <Text style={styles.value} numberOfLines={1}>
                      {quote!.vendor.name}
                    </Text>
                    <RoundIcon name="call-outline" onPress={callVendor} label={`Call ${quote!.vendor.name}`} />
                    <RoundIcon name="chatbubble-ellipses-outline" onPress={() => setMessageOpen(true)} label={`Message ${quote!.vendor.name}`} />
                  </View>
                  <Text style={styles.value}>{formatNaira(quote!.vendorTotal)}</Text>
                </View>
                {note ? (
                  <Pressable style={styles.note} onPress={() => setMessageOpen(true)}>
                    <Ionicons name="chatbubble-outline" size={14} color={colors.purpleDark} />
                    <Text style={styles.noteText} numberOfLines={1}>
                      {note}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            ) : error ? (
              <View style={styles.rowBetween}>
                <Text style={[styles.value, styles.errorText]} numberOfLines={2}>
                  {error}
                </Text>
                <Pressable onPress={reload} hitSlop={8}>
                  <Text style={styles.retry}>Try again</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.rowBetween}>
                  <View style={[styles.rowStart, { flexShrink: 1 }]}>
                    <ActivityIndicator size="small" color={colors.purple} />
                    <Text style={styles.searchingText} numberOfLines={1}>
                      Looking for vendor…
                    </Text>
                  </View>
                  <SearchingBar style={{ width: 64 }} segment={0.5} />
                </View>
                <SearchingBar style={{ marginTop: 10 }} segment={0.4} />
              </>
            )}
          </View>

          <Dashes />

          <View style={styles.actions}>
            <Pressable
              style={[styles.payBtn, !vendorReady && styles.payBtnOff]}
              disabled={!vendorReady}
              onPress={goToPayment}>
              <Text style={styles.payText}>Payment</Text>
            </Pressable>
            <Pressable
              style={[styles.reloadBtn, searching && { opacity: 0.5 }]}
              disabled={searching}
              onPress={reload}
              accessibilityLabel="Find another vendor">
              <Ionicons name="reload" size={26} color={colors.ink} />
            </Pressable>
          </View>

          {card && screen.width > 0
            ? dividers.flatMap((y, i) => [
                <Notch key={`l${i}`} side="left" centerY={y} card={card} screen={screen} />,
                <Notch key={`r${i}`} side="right" centerY={y} card={card} screen={screen} />,
              ])
            : null}
        </View>
      </View>

      {toast ? (
        <View style={[styles.toast, { bottom: Math.max(insets.bottom, 16) + 12 }]} pointerEvents="none">
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <PriceCompareSheet visible={compareOpen} onClose={() => setCompareOpen(false)} items={items} quote={quote} />
      <VendorMessageSheet
        visible={messageOpen}
        onClose={() => setMessageOpen(false)}
        vendorName={quote?.vendor.name ?? "vendor"}
        initialText={note}
        onSend={sendNote}
      />
      <MarketPickerSheet
        visible={marketOpen}
        onClose={() => setMarketOpen(false)}
        markets={markets}
        loading={marketsLoading}
        currentId={quote?.market.id ?? market?.id ?? null}
        onPick={pickMarket}
      />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.heroBg },

  topBar: {
    marginHorizontal: 16,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 8,
  },
  topIcon: { padding: 4 },
  marketLink: { flexShrink: 1, maxWidth: "34%" },
  marketText: { fontSize: 15, fontWeight: "800", color: colors.purple },
  addressText: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.ink },

  center: { flex: 1, justifyContent: "center", paddingHorizontal: 24, paddingBottom: 24 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 40,
    paddingHorizontal: 24,
    paddingTop: CARD_PAD_TOP,
    paddingBottom: 18,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },

  bagWrap: { alignSelf: "center", marginBottom: 14 },
  bag: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.lavender,
    borderWidth: 1,
    borderColor: "#E4D6F5",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -2,
    right: -8,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    backgroundColor: colors.purpleDark,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: "800" },

  caption: { textAlign: "center", fontSize: 16, fontWeight: "600", color: colors.ink },
  total: { textAlign: "center", fontSize: 40, fontWeight: "800", color: colors.ink, letterSpacing: 0.5, marginTop: 6 },
  totalLoading: { height: 54, alignItems: "center", justifyContent: "center" },
  estimate: { textAlign: "center", fontSize: 14, color: colors.muted, marginTop: 4 },

  divider: {
    marginVertical: GAP,
    marginHorizontal: -8,
    height: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    overflow: "hidden",
  },
  dash: { width: 5, height: 1, backgroundColor: "#D9D0E6" },

  details: { fontSize: 20, fontWeight: "800", color: colors.ink, marginBottom: 10 },
  label: { fontSize: 13, color: colors.muted, marginTop: 14, marginBottom: 6 },
  value: { fontSize: 16, fontWeight: "700", color: colors.ink, flexShrink: 1 },
  rowStart: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  roundIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },

  searchingText: { fontSize: 16, color: colors.muted, flexShrink: 1 },
  errorText: { color: "#B42318", fontWeight: "600", flex: 1 },
  retry: { fontSize: 14, fontWeight: "800", color: colors.purple },

  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: colors.lavender,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  noteText: { fontSize: 13, color: colors.purpleDark, flexShrink: 1 },

  track: { height: 4, borderRadius: 2, backgroundColor: colors.line, overflow: "hidden" },
  trackFill: { height: 4, borderRadius: 2, backgroundColor: colors.purple },

  notch: { position: "absolute", width: NOTCH * 2, height: NOTCH * 2, borderRadius: NOTCH, overflow: "hidden" },

  actions: { flexDirection: "row", alignItems: "center", gap: 12 },
  payBtn: { flex: 1, height: 60, borderRadius: 30, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center" },
  payBtnOff: { backgroundColor: "#BFA0E3" },
  payText: { color: colors.white, fontSize: 18, fontWeight: "800" },
  reloadBtn: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#F1F0F3", alignItems: "center", justifyContent: "center" },

  toast: {
    position: "absolute",
    left: 24,
    right: 24,
    backgroundColor: colors.ink,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    zIndex: 50,
  },
  toastText: { color: colors.white, fontSize: 14, textAlign: "center" },
});