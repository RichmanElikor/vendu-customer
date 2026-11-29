import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Href, Redirect, useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../context/LocationContext";
import { colors, formatNaira } from "../constants/vendu";
import { ApiError } from "../api/client";
import { CustomerQuote } from "../api/payments";
import { Market, fetchMarkets, nextVendor, startCheckout } from "../api/checkoutQuote";
import {
  addressKeyOf,
  cartKeyOf,
  peekCheckout,
  rememberQuote,
  restoreCheckout,
  saveCheckout,
} from "../api/quoteCache";
import { Box, Dashes, GAP, Notch, TicketBackground } from "../components/ticket/TicketParts";
import { PriceCompareSheet } from "../components/checkout/PriceCompareSheet";
import { VendorMessageSheet } from "../components/checkout/VendorMessageSheet";
import { MarketPickerSheet } from "../components/checkout/MarketPickerSheet";

const CARD_PAD_TOP = 22;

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

  const lat = deliveryAddress?.latitude;
  const lng = deliveryAddress?.longitude;
  const address = deliveryAddress?.address;
  const cartKey = cartKeyOf(items);
  const addressKey = addressKeyOf(address, lat, lng);

  // Coming back to checkout with the same cart, address and user? Show what we had.
  const [restored] = useState(() => restoreCheckout(cartKey, addressKey, user?.id));

  const [quote, setQuote] = useState<CustomerQuote | null>(restored?.quote ?? null);
  const [searching, setSearching] = useState(!restored);
  const [error, setError] = useState<string | null>(null);
  const [market, setMarket] = useState<{ id: string; name: string } | null>(restored?.market ?? null); // set when picked by the customer
  const [note, setNote] = useState(restored?.note ?? "");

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
  const [cardBox, setCardBox] = useState<Box | null>(null);
  const card = cardBox ? { ...cardBox, x: area.x + cardBox.x, y: area.y + cardBox.y } : null;
  // Heights of the top and middle sections. The cut-outs sit on the dashed lines
  // between them, so they move whenever a section grows (e.g. a note is added).
  const [topH, setTopH] = useState(0);
  const [midH, setMidH] = useState(0);
  const dividers =
    topH > 0 && midH > 0
      ? [CARD_PAD_TOP + topH + GAP, CARD_PAD_TOP + topH + GAP * 2 + 1 + midH + GAP]
      : [];

  // Only the latest search may update the screen (Reload can be tapped quickly).
  const searchId = useRef(0);

  // Asks the backend for a vendor and their real prices.
  // fallback: the quote we already have, kept if the backend finds nobody new.
  const runSearch = useCallback(
    async (request: () => Promise<CustomerQuote>, fallback: CustomerQuote | null = null) => {
      const id = ++searchId.current;
      setSearching(true);
      setError(null);
      setQuote(null);
      try {
        const result = await request();
        if (id !== searchId.current) return;
        setQuote(result);
      } catch (err) {
        if (id !== searchId.current) return;
        const e = err as ApiError;
        if (e.data?.quote) {
          // NO_OTHER_VENDOR or QUOTE_LIMIT: the backend sends back the vendor we already had.
          setQuote(e.data.quote);
          flash(e.message);
        } else if (fallback) {
          setQuote(fallback);
          flash(e.message || "Couldn't find another vendor right now");
        } else if (e.status === 401) {
          setError("Please sign in again to see the vendor's price");
        } else {
          setError(e.message || "We couldn't find a vendor right now");
        }
      } finally {
        if (id === searchId.current) setSearching(false);
      }
    },
    []
  );

  // A new checkout: in the nearest market, or the one the customer picked.
  const startNew = useCallback(
    (marketId: string | null) => {
      if (!user) {
        setSearching(false);
        setError("Sign in to see the vendor's price");
        return;
      }
      if (!address) {
        setSearching(false);
        setError("Set a delivery address first");
        return;
      }
      runSearch(() =>
        startCheckout({
          items: items.map((i) => ({ unitId: i.unitId, quantity: i.quantity })),
          deliveryAddress: address,
          deliveryLatitude: lat ?? null,
          deliveryLongitude: lng ?? null,
          preferredMarketId: marketId,
        })
      );
    },
    // items are read when the search starts; the cart can't change while on this screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, address, lat, lng, runSearch]
  );

  // First search, and again whenever the delivery address or the signed-in user changes.
  // Skipped on the first run when we came back to a checkout we already had.
  const skipFirstSearch = useRef(!!restored);
  useEffect(() => {
    if (items.length === 0) return;
    if (skipFirstSearch.current) {
      skipFirstSearch.current = false;
      return;
    }
    setMarket(null);
    startNew(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startNew]);

  // Remember this checkout, so leaving and coming back keeps the same vendor.
  useEffect(() => {
    if (!quote || !user) return;
    saveCheckout({ quote, note, market, cartKey, addressKey, userId: user.id });
  }, [quote, note, market, cartKey, addressKey, user]);

  // Back from the payment screen: pick up a newer price it received,
  // or search again if payment said this checkout timed out.
  useFocusEffect(
    useCallback(() => {
      if (!quote || searching) return;
      const mem = peekCheckout();
      if (!mem) {
        startNew(market?.id ?? null);
      } else if (mem.quote.sessionId === quote.sessionId && mem.quote.quoteId !== quote.quoteId) {
        setQuote(mem.quote);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [quote, searching])
  );

  if (items.length === 0) return <Redirect href="/order" />;

  const marketName = quote?.market.name ?? market?.name ?? null;

  // Back to the order page (the page checkout was opened from).
  function close() {
    if (router.canGoBack()) router.back();
    else router.replace("/order");
  }
  const vendorReady = !!quote && !searching;

  // The reload button: the backend picks the next vendor and remembers who was skipped.
  function reload() {
    if (searching) return;
    if (!quote) {
      startNew(market?.id ?? null);
      return;
    }
    const current = quote;
    runSearch(() => nextVendor(current.sessionId), current);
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
    startNew(m.id);
  }

  function callVendor() {
    if (!quote?.vendor.phone) {
      flash("This vendor can't take calls right now");
      return;
    }
    Linking.openURL(`tel:${quote.vendor.phone}`);
  }

  function sendNote(text: string) {
    setNote(text);
    setMessageOpen(false);
    flash(`Message saved for ${quote?.vendor.name ?? "the vendor"}`);
  }

  // Hand the quote to the payment screen so it opens instantly.
  function goToPayment() {
    if (!quote) return;
    rememberQuote(quote);
    // "as Href": the route list Expo generates can be out of date and not know /payment yet.
    const href = { pathname: "/payment", params: { quoteId: quote.quoteId, note } } as unknown as Href;
    router.push(href);
  }

  const needsSignIn = !user;

  return (
    <TicketBackground onLayout={(e) => setScreen({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      {/* Top bar: close · market → delivery address · edit address */}
      <View style={[styles.topBar, { marginTop: insets.top + 10 }]}>
        <Pressable onPress={close} accessibilityLabel="Close checkout" hitSlop={8} style={styles.topIcon}>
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
            {/* Bag: opens the cart with Vendu's estimate slashed beside the vendor's price */}
            <Pressable
              style={styles.bagWrap}
              onPress={() => setCompareOpen(true)}
              hitSlop={8}
              accessibilityLabel="See your cart with the vendor's prices">
              <View style={styles.bag}>
                <Ionicons name="bag-check" size={36} color={colors.purple} />
              </View>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{count}</Text>
              </View>
            </Pressable>

            <Text style={styles.caption}>Vendor's Price</Text>

            {vendorReady ? (
              <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
                {formatNaira(quote!.subtotal)}
              </Text>
            ) : (
              <View style={styles.totalLoading}>
                {searching ? <SearchingBar style={{ width: 190 }} /> : <Text style={styles.estimate}>—</Text>}
              </View>
            )}

            <Text style={styles.estimate}>Vendu estimate {formatNaira(quote?.estimateTotal ?? estimateTotal)}</Text>
          </View>

          <Dashes />

          <View onLayout={(e) => setMidH(e.nativeEvent.layout.height)}>
            <Text style={styles.details}>Details</Text>

            {/* Market — edit icon at the end of the line */}
            <Text style={styles.label}>Market</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.value} numberOfLines={1}>
                {marketName ?? (searching ? "Finding the nearest market…" : "—")}
              </Text>
              <RoundIcon name="pencil" onPress={openMarketPicker} label="Choose another market" />
            </View>

            {/* Vendor — call and message icons at the end of the line */}
            <Text style={styles.label}>Vendor</Text>
            {vendorReady ? (
              <>
                <View style={styles.rowBetween}>
                  <Text style={styles.value} numberOfLines={1}>
                    {quote!.vendor.name}
                  </Text>
                  <View style={styles.rowStart}>
                    <RoundIcon name="call-outline" onPress={callVendor} label={`Call ${quote!.vendor.name}`} />
                    <RoundIcon name="chatbubble-ellipses-outline" onPress={() => setMessageOpen(true)} label={`Message ${quote!.vendor.name}`} />
                  </View>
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
                {needsSignIn ? (
                  <Pressable onPress={() => router.push("/login")} hitSlop={8}>
                    <Text style={styles.retry}>Sign in</Text>
                  </Pressable>
                ) : !address ? (
                  <Pressable onPress={() => router.push("/address")} hitSlop={8}>
                    <Text style={styles.retry}>Set address</Text>
                  </Pressable>
                ) : (
                  <Pressable onPress={reload} hitSlop={8}>
                    <Text style={styles.retry}>Try again</Text>
                  </Pressable>
                )}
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

            {/* Rider fee — paid to the rider on delivery */}
            <Text style={styles.label}>Delivery fee</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.value}>Rider fee</Text>
              <Text style={styles.value}>{quote ? formatNaira(quote.riderFee) : "—"}</Text>
            </View>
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
    </TicketBackground>
  );
}

const styles = StyleSheet.create({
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