import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, formatNaira } from "../constants/vendu";
import { ApiError } from "../api/client";
import {
  CustomerQuote,
  PaymentMethod,
  amountDueNow,
  getPaymentStatus,
  getQuote,
  payForQuote,
} from "../api/payments";
import { cachedQuote, forgetCheckout, updateCheckoutQuote } from "../api/quoteCache";
import { Box, Dashes, GAP, Notch, TicketBackground } from "../components/ticket/TicketParts";

const CARD_PAD_TOP = 22;
const CARD_PAD_BOTTOM = 18;
const POLL_EVERY_MS = 3000;
const POLL_FOR_MS = 90000;
// The customer closed Paystack's page: check briefly in case they had already paid.
const POLL_AFTER_CLOSE_MS = 12000;

type Phase = "choose" | "confirming" | "waiting" | "unfinished" | "failed" | "expired";

const METHODS: { id: PaymentMethod; title: string; detail: string; icon: any }[] = [
  { id: "CARD", title: "Card", detail: "Visa, Mastercard, Verve", icon: "card-outline" },
  { id: "BANK_TRANSFER", title: "Bank transfer", detail: "Transfer from any Nigerian bank app", icon: "business-outline" },
];

// "Price held for 8:41 · " — its own component so only this text
// re-renders every second, not the whole screen.
function HoldTimer({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, new Date(until).getTime() - now);
  if (left === 0) return <>Price hold ended, tap Pay to refresh · </>;
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return <>{`Price held for ${m}:${String(s).padStart(2, "0")} · `}</>;
}

export default function PaymentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // quoteId comes from checkout. reference is set when the app reopens from Paystack.
  const params = useLocalSearchParams<{ quoteId?: string; note?: string; reference?: string }>();

  // Shown instantly from checkout's copy, then refreshed from the server.
  const [quote, setQuote] = useState<CustomerQuote | null>(() => cachedQuote(params.quoteId));
  // No quote and no payment reference means there's nothing to pay for: say so instead of spinning.
  const [loadError, setLoadError] = useState<string | null>(
    !params.quoteId && !params.reference ? "We couldn't find this checkout. Go back and tap Payment again." : null
  );
  const [loadKey, setLoadKey] = useState(0);
  const [method, setMethod] = useState<PaymentMethod>("CARD");
  const [paying, setPaying] = useState(false);
  const [phase, setPhase] = useState<Phase>(params.reference ? "confirming" : "choose");
  const [banner, setBanner] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const reference = useRef<string | null>(params.reference ?? null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const pollRun = useRef(0); // bumping this stops an older polling loop
  const [statusAmounts, setStatusAmounts] = useState<{ amount: number; deliveryFee: number } | null>(null);

  // Ticket cut-out layout
  const [screen, setScreen] = useState({ width: 0, height: 0 });
  const [area, setArea] = useState({ x: 0, y: 0 });
  const [cardBox, setCardBox] = useState<Box | null>(null);
  const [topH, setTopH] = useState(0);
  const [actionsH, setActionsH] = useState(0);
  const card = cardBox ? { ...cardBox, x: area.x + cardBox.x, y: area.y + cardBox.y } : null;
  const dividers =
    card && topH > 0 && actionsH > 0
      ? [CARD_PAD_TOP + topH + GAP, card.height - CARD_PAD_BOTTOM - actionsH - GAP]
      : [];

  // Load the quote being paid for (the backend is the source of truth for amounts).
  useEffect(() => {
    if (!params.quoteId) return;
    let alive = true;
    const hadCopy = !!cachedQuote(params.quoteId);
    if (!hadCopy) setLoadError(null);
    getQuote(params.quoteId)
      .then((q) => {
        if (!alive) return;
        setQuote(q);
        updateCheckoutQuote(q);
      })
      .catch((e) => {
        // With checkout's copy on screen, a slow or failed refresh is fine:
        // the backend re-checks the price when Pay is tapped anyway.
        if (alive && !hadCopy) setLoadError(e.message || "Couldn't load your checkout.");
      });
    return () => {
      alive = false;
    };
  }, [params.quoteId, loadKey]);

  // Timed out: the next visit to checkout should look for a vendor again.
  useEffect(() => {
    if (phase === "expired") forgetCheckout();
  }, [phase]);

  function backToCheckout() {
    if (router.canGoBack()) router.back();
    else router.replace("/checkout");
  }

  // Show the price-change notice: jump back to the top of the card.
  useEffect(() => {
    if (banner) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [banner]);

  // Stop polling when leaving the screen.
  useEffect(() => () => void pollRun.current++, []);

  const goToConfirmation = useCallback(
    (orderId: string, amount: number, deliveryFee: number) => {
      router.replace({
        pathname: "/order-confirmation",
        params: { orderId, paid: String(amount), deliveryFee: String(deliveryFee) },
      });
    },
    [router]
  );

  // Ask the backend every 3 seconds, for up to 90 seconds.
  //   closedEarly: the customer closed Paystack's page; check for 12 seconds only,
  //   then offer to pay again (a card that was never charged shouldn't wait 90 seconds).
  const pollStatus = useCallback(async (closedEarly = false) => {
    const ref = reference.current;
    if (!ref) return;
    const run = ++pollRun.current;
    setPhase("confirming");
    const started = Date.now();
    const limit = closedEarly ? POLL_AFTER_CLOSE_MS : POLL_FOR_MS;
    while (run === pollRun.current) {
      try {
        const s = await getPaymentStatus(ref);
        if (run !== pollRun.current) return;
        setStatusAmounts({ amount: s.amount, deliveryFee: s.deliveryFee });
        if (s.state === "PAID") return goToConfirmation(s.orderId, s.amount, s.deliveryFee);
        if (s.state === "FAILED") return setPhase("failed");
        if (s.state === "CANCELLED") return setPhase("expired");
      } catch {
        // network blip: keep trying until the time runs out
      }
      if (Date.now() - started > limit) return setPhase(closedEarly ? "unfinished" : "waiting");
      await new Promise((r) => setTimeout(r, POLL_EVERY_MS));
    }
  }, [goToConfirmation]);

  // Reopened from Paystack with a reference: go straight to confirming.
  useEffect(() => {
    if (params.reference) pollStatus(false);
  }, [params.reference, pollStatus]);

  async function pay() {
    if (!quote || paying) return;
    setPaying(true);
    setBanner(null);
    setErrorText(null);
    const returnUrl = Linking.createURL("payment-return");
    try {
      const result = await payForQuote(quote.quoteId, { method, note: params.note || null, returnUrl });
      reference.current = result.reference;
      // Paystack's own checkout handles the card or transfer details; we never see them.
      const browser = await WebBrowser.openAuthSessionAsync(result.authorizationUrl, returnUrl);
      // Came back through Paystack's redirect: confirm normally. Closed the page: check briefly.
      pollStatus(browser.type !== "success");
    } catch (err) {
      const e = err as ApiError;
      if ((e.code === "PRICE_CHANGED" || e.code === "QUOTE_EXPIRED") && e.data?.quote) {
        setQuote(e.data.quote);
        updateCheckoutQuote(e.data.quote); // checkout shows the new price too when you go back
        setBanner(
          e.code === "PRICE_CHANGED"
            ? "The vendor's price changed. Check the new amount, then tap Pay."
            : "Prices are held for 10 minutes. Here's the updated amount."
        );
      } else if (e.code === "ALREADY_PAID" && e.data?.orderId) {
        goToConfirmation(e.data.orderId, amountDueNow(quote), quote.riderFee);
      } else if (e.code === "ORDER_EXPIRED" || e.code === "SESSION_EXPIRED") {
        setPhase("expired");
      } else {
        setErrorText(e.message || "Payment couldn't start. Please try again.");
      }
    } finally {
      setPaying(false);
    }
  }

  const payNow = quote ? amountDueNow(quote) : statusAmounts?.amount ?? null;
  const deliveryFee = quote ? quote.riderFee : statusAmounts?.deliveryFee ?? null;
  const compact = windowHeight < 720; // small phones: smaller header so "Pay with" stays in view
  const itemCount = quote?.lines.length ?? 0;
  const resuming = !params.quoteId && !!params.reference;

  return (
    <TicketBackground onLayout={(e) => setScreen({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>

      {/* Top bar */}
      <View style={[styles.topBar, { marginTop: insets.top + 10 }]}>
        <Pressable onPress={backToCheckout} hitSlop={8} style={styles.topIcon} accessibilityLabel="Back to checkout">
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <Text style={styles.topTitle}>Payment</Text>
        <View style={styles.secure}>
          <Ionicons name="lock-closed" size={14} color={colors.greenInk} />
          <Text style={styles.secureText}>Secure</Text>
        </View>
      </View>

      <View
        style={styles.center}
        pointerEvents="box-none"
        onLayout={(e) => setArea({ x: e.nativeEvent.layout.x, y: e.nativeEvent.layout.y })}>
        <View style={styles.card} onLayout={(e) => setCardBox(e.nativeEvent.layout)}>
          {/* Amount charged now */}
          <View onLayout={(e) => setTopH(e.nativeEvent.layout.height)}>
            {!compact ? (
              <View style={styles.iconWrap}>
                <Ionicons name="wallet" size={32} color={colors.purple} />
              </View>
            ) : null}
            <Text style={styles.caption}>Pay now</Text>
            {payNow != null ? (
              <Text style={[styles.total, compact && styles.totalCompact]} numberOfLines={1} adjustsFontSizeToFit>
                {formatNaira(payNow)}
              </Text>
            ) : loadError ? (
              <Text style={[styles.total, compact && styles.totalCompact]}>—</Text>
            ) : (
              <ActivityIndicator color={colors.purple} style={{ height: 54 }} />
            )}
            <Text style={styles.sub}>
              {deliveryFee != null ? `Delivery fee of ${formatNaira(deliveryFee)} is paid to your rider` : resuming ? "Checking your payment" : " "}
            </Text>
          </View>

          <Dashes />

          <ScrollView ref={scrollRef} style={styles.middle} contentContainerStyle={{ paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
            {banner ? (
              <View style={styles.banner}>
                <Ionicons name="alert-circle" size={18} color="#8A4B00" />
                <Text style={styles.bannerText}>{banner}</Text>
              </View>
            ) : null}

            {loadError && !quote ? (
              <StatusPanel icon={<Ionicons name="cloud-offline-outline" size={36} color={colors.purple} />} title="Couldn't open payment">
                {loadError}
              </StatusPanel>
            ) : phase === "choose" && quote ? (
              <>
                <Text style={[styles.section, { marginTop: 0 }]}>Pay with</Text>
                {METHODS.map((m) => {
                  const on = m.id === method;
                  return (
                    <Pressable
                      key={m.id}
                      style={[styles.method, on && styles.methodOn]}
                      onPress={() => setMethod(m.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}>
                      <View style={[styles.methodIcon, on && styles.methodIconOn]}>
                        <Ionicons name={m.icon} size={20} color={on ? colors.white : colors.purple} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.methodTitle}>{m.title}</Text>
                        <Text style={styles.methodDetail}>{m.detail}</Text>
                      </View>
                      <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
                    </Pressable>
                  );
                })}
                <View style={styles.delivery}>
                  <View style={styles.deliveryIcon}>
                    <Ionicons name="bicycle" size={20} color={colors.purple} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.deliveryHead}>
                      <Text style={styles.deliveryTitle}>Delivery fee</Text>
                      <Text style={styles.deliveryAmount}>{formatNaira(quote.riderFee)}</Text>
                    </View>
                    <Text style={styles.deliveryText}>Pay your rider when your order arrives, by cash or transfer.</Text>
                  </View>
                </View>

                <Text style={[styles.section, { marginTop: 14 }]}>Order</Text>
                <Row label={`${quote.vendor.name} · ${quote.market.name}`} muted />
                <Row label={`Items (${itemCount})`} value={formatNaira(quote.subtotal)} />
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Pay now</Text>
                  <Text style={styles.totalValue}>{formatNaira(payNow!)}</Text>
                </View>

                {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}
              </>
            ) : phase === "confirming" ? (
              <StatusPanel icon={<ActivityIndicator size="large" color={colors.purple} />} title="Confirming your payment…">
                This takes a few seconds. Please keep the app open.
              </StatusPanel>
            ) : phase === "waiting" ? (
              <StatusPanel icon={<Ionicons name="hourglass-outline" size={36} color={colors.purple} />} title="Still waiting for your payment">
                Bank transfers can take a few minutes. Your order starts automatically once the money arrives, and you
                won't be charged twice.
              </StatusPanel>
            ) : phase === "unfinished" ? (
              <StatusPanel icon={<Ionicons name="alert-circle-outline" size={38} color={colors.purple} />} title="Payment not finished">
                The payment page was closed before we got your money. If you didn't pay, nothing was taken: tap Pay again. If
                you sent a transfer, tap Check again in a minute.
              </StatusPanel>
            ) : phase === "failed" ? (
              <StatusPanel icon={<Ionicons name="close-circle" size={40} color="#B42318" />} title="Payment didn't go through">
                No money was taken. You can try again with the same or a different method.
              </StatusPanel>
            ) : phase === "expired" ? (
              <StatusPanel icon={<Ionicons name="time-outline" size={38} color={colors.purple} />} title="This checkout timed out">
                Go back to checkout to get the vendor's latest price.
              </StatusPanel>
            ) : (
              <ActivityIndicator color={colors.purple} style={{ marginVertical: 30 }} />
            )}
          </ScrollView>

          <Dashes />

          <View onLayout={(e) => setActionsH(e.nativeEvent.layout.height)}>
            {loadError && !quote ? (
              <View style={styles.twoButtons}>
                {params.quoteId ? (
                  <Pressable style={[styles.payBtn, { flex: 1 }]} onPress={() => setLoadKey((k) => k + 1)}>
                    <Text style={styles.payText}>Try again</Text>
                  </Pressable>
                ) : null}
                <Pressable style={params.quoteId ? styles.secondaryBtn : [styles.payBtn, { flex: 1 }]} onPress={backToCheckout}>
                  <Text style={params.quoteId ? styles.secondaryText : styles.payText}>Back to checkout</Text>
                </Pressable>
              </View>
            ) : phase === "choose" ? (
              <>
                <Pressable
                  style={[styles.payBtn, (!quote || paying) && styles.payBtnOff]}
                  disabled={!quote || paying}
                  onPress={pay}>
                  {paying ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.payText}>{payNow != null ? `Pay ${formatNaira(payNow)}` : "Pay"}</Text>
                  )}
                </Pressable>
                <Text style={styles.footnote}>
                  {quote ? <HoldTimer until={quote.expiresAt} /> : null}
                  Secured by Paystack
                </Text>
              </>
            ) : phase === "unfinished" ? (
              <View style={styles.twoButtons}>
                <Pressable
                  style={[styles.payBtn, { flex: 1 }]}
                  onPress={() => (quote ? setPhase("choose") : backToCheckout())}>
                  <Text style={styles.payText}>Pay again</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} onPress={() => pollStatus(false)}>
                  <Text style={styles.secondaryText}>Check again</Text>
                </Pressable>
              </View>
            ) : phase === "waiting" ? (
              <View style={styles.twoButtons}>
                <Pressable style={[styles.payBtn, { flex: 1 }]} onPress={() => pollStatus(false)}>
                  <Text style={styles.payText}>Check again</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} onPress={() => router.replace("/orders")}>
                  <Text style={styles.secondaryText}>My orders</Text>
                </Pressable>
              </View>
            ) : phase === "failed" ? (
              <Pressable
                style={styles.payBtn}
                onPress={() => (quote ? setPhase("choose") : backToCheckout())}>
                <Text style={styles.payText}>{quote ? "Try again" : "Go back"}</Text>
              </Pressable>
            ) : phase === "expired" ? (
              <Pressable style={styles.payBtn} onPress={backToCheckout}>
                <Text style={styles.payText}>Back to checkout</Text>
              </Pressable>
            ) : (
              <Text style={styles.footnote}>Secured by Paystack</Text>
            )}
          </View>

          {card && screen.width > 0
            ? dividers.flatMap((y, i) => [
                <Notch key={`l${i}`} side="left" centerY={y} card={card} screen={screen} />,
                <Notch key={`r${i}`} side="right" centerY={y} card={card} screen={screen} />,
              ])
            : null}
        </View>
      </View>
    </TicketBackground>
  );
}

function Row({ label, value, muted }: { label: string; value?: string; muted?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, muted && styles.rowMuted]} numberOfLines={1}>
        {label}
      </Text>
      {value ? <Text style={styles.rowValue}>{value}</Text> : null}
    </View>
  );
}

function StatusPanel({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <View style={styles.status}>
      {icon}
      <Text style={styles.statusTitle}>{title}</Text>
      <Text style={styles.statusText}>{children}</Text>
    </View>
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
    gap: 10,
  },
  topIcon: { padding: 4 },
  topTitle: { flex: 1, fontSize: 18, fontWeight: "800", color: colors.ink },
  secure: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.green50, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  secureText: { fontSize: 12, fontWeight: "700", color: colors.greenInk },

  center: { flex: 1, justifyContent: "center", paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 40,
    paddingHorizontal: 24,
    paddingTop: CARD_PAD_TOP,
    paddingBottom: CARD_PAD_BOTTOM,
    width: "100%",
    maxWidth: 440,
    maxHeight: "100%",
    alignSelf: "center",
  },

  iconWrap: {
    alignSelf: "center",
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.lavender,
    borderWidth: 1,
    borderColor: "#E4D6F5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  caption: { textAlign: "center", fontSize: 16, fontWeight: "600", color: colors.ink },
  total: { textAlign: "center", fontSize: 40, fontWeight: "800", color: colors.ink, letterSpacing: 0.5, marginTop: 4 },
  totalCompact: { fontSize: 32 },
  sub: { textAlign: "center", fontSize: 13, color: colors.muted, marginTop: 4 },

  middle: { flexGrow: 0, flexShrink: 1 },
  banner: { flexDirection: "row", gap: 8, alignItems: "flex-start", backgroundColor: "#FFF4E0", borderRadius: 14, padding: 12, marginBottom: 6 },
  bannerText: { flex: 1, fontSize: 13, color: "#8A4B00", fontWeight: "600" },

  section: { fontSize: 18, fontWeight: "800", color: colors.ink, marginTop: 8, marginBottom: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 5 },
  rowLabel: { fontSize: 15, color: colors.ink, flexShrink: 1 },
  rowMuted: { color: colors.muted, fontSize: 14 },
  rowValue: { fontSize: 15, fontWeight: "700", color: colors.ink },
  totalRow: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line, marginTop: 6, paddingTop: 10 },
  totalLabel: { fontSize: 16, fontWeight: "800", color: colors.ink },
  totalValue: { fontSize: 17, fontWeight: "800", color: colors.ink },

  delivery: { flexDirection: "row", gap: 12, backgroundColor: colors.lavender, borderRadius: 18, padding: 14, marginTop: 4 },
  deliveryIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  deliveryHead: { flexDirection: "row", justifyContent: "space-between" },
  deliveryTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  deliveryAmount: { fontSize: 15, fontWeight: "800", color: colors.ink },
  deliveryText: { fontSize: 13, color: colors.muted, marginTop: 2 },

  method: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, borderWidth: 1.5, borderColor: colors.line, marginBottom: 10 },
  methodOn: { borderColor: colors.purple, backgroundColor: "#FBF7FF" },
  methodIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  methodIconOn: { backgroundColor: colors.purple },
  methodTitle: { fontSize: 16, fontWeight: "700", color: colors.ink },
  methodDetail: { fontSize: 13, color: colors.muted, marginTop: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: "#CFC4DF", alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: colors.purple },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.purple },

  errorText: { color: "#B42318", fontSize: 14, fontWeight: "600", marginTop: 6 },

  status: { alignItems: "center", paddingVertical: 22, paddingHorizontal: 8, gap: 10 },
  statusTitle: { fontSize: 18, fontWeight: "800", color: colors.ink, textAlign: "center" },
  statusText: { fontSize: 14, color: colors.muted, textAlign: "center", lineHeight: 20 },

  payBtn: { height: 60, borderRadius: 30, backgroundColor: colors.purple, alignItems: "center", justifyContent: "center" },
  payBtnOff: { backgroundColor: "#BFA0E3" },
  payText: { color: colors.white, fontSize: 18, fontWeight: "800" },
  footnote: { textAlign: "center", fontSize: 12, color: colors.muted, marginTop: 10 },
  twoButtons: { flexDirection: "row", gap: 12 },
  secondaryBtn: { height: 60, borderRadius: 30, paddingHorizontal: 22, backgroundColor: "#F1F0F3", alignItems: "center", justifyContent: "center" },
  secondaryText: { color: colors.ink, fontSize: 16, fontWeight: "800" },
});