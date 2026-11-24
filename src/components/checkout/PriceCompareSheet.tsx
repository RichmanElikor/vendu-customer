import { ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "../BottomSheet";
import { CartItem } from "../../context/CartContext";
import { VendorQuote } from "../../api/checkoutQuote";
import { colors, formatNaira, formatQty } from "../../constants/vendu";

// Opened from the market name in the top bar.
// Shows every cart line at the vendor's price, with Vendu's estimate slashed beside it.
export function PriceCompareSheet({
  visible,
  onClose,
  items,
  quote,
}: {
  visible: boolean;
  onClose: () => void;
  items: CartItem[];
  quote: VendorQuote | null;
}) {
  const priceFor = (unitId: string) => quote?.lines.find((l) => l.unitId === unitId)?.vendorPrice ?? null;
  const estimateTotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return (
    <BottomSheet visible={visible} onClose={onClose} ratio={0.72}>
      <Text style={styles.title}>Your cart</Text>
      <Text style={styles.sub}>
        {quote ? `${quote.vendor.name} · ${quote.market.name}` : "Finding vendor prices…"}
      </Text>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
        {items.map((item, i) => {
          const vendorPrice = priceFor(item.unitId);
          const estimateLine = item.price * item.quantity;
          const vendorLine = vendorPrice != null ? vendorPrice * item.quantity : null;
          const diff = vendorLine != null ? vendorLine - estimateLine : 0;

          return (
            <View key={item.unitId} style={[styles.row, i < items.length - 1 && styles.rowDivider]}>
              <View style={styles.thumb}>
                <Text style={styles.thumbText}>{item.name.charAt(0).toUpperCase()}</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.meta}>
                  {formatQty(item.quantity)} × {item.unitLabel}
                  {item.unitDetail ? ` · ${item.unitDetail}` : ""}
                </Text>
              </View>

              <View style={styles.prices}>
                {vendorLine != null ? (
                  <>
                    <Text style={styles.vendorPrice}>{formatNaira(vendorLine)}</Text>
                    <Text style={styles.estimate}>{formatNaira(estimateLine)}</Text>
                    {diff !== 0 ? (
                      <Text style={[styles.diff, diff > 0 ? styles.diffUp : styles.diffDown]}>
                        {diff > 0 ? "+" : "−"}
                        {formatNaira(Math.abs(diff), false)}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={styles.vendorPrice}>{formatNaira(estimateLine)}</Text>
                )}
              </View>
            </View>
          );
        })}

        <View style={styles.summary}>
          <Line label="Vendu estimate" value={formatNaira(estimateTotal)} struck={!!quote} />
          {quote ? (
            <>
              <Line label="Vendor price" value={formatNaira(quote.vendorTotal)} />
              <Line label="Rider fee" value={formatNaira(quote.riderFee)} />
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{formatNaira(quote.vendorTotal + quote.riderFee)}</Text>
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

function Line({ label, value, struck }: { label: string; value: string; struck?: boolean }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={[styles.lineValue, struck && styles.struck]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "800", color: colors.ink, paddingHorizontal: 6 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 2, marginBottom: 12, paddingHorizontal: 6 },

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 6 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  thumb: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  thumbText: { fontSize: 18, fontWeight: "800", color: colors.purple },
  name: { fontSize: 16, fontWeight: "700", color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },

  prices: { alignItems: "flex-end" },
  vendorPrice: { fontSize: 15, fontWeight: "800", color: colors.ink },
  estimate: { fontSize: 12, color: colors.muted, textDecorationLine: "line-through", marginTop: 2 },
  diff: { fontSize: 11, fontWeight: "700", marginTop: 3, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, overflow: "hidden" },
  diffUp: { color: "#B42318", backgroundColor: "#FEECEB" },
  diffDown: { color: colors.greenInk, backgroundColor: colors.green50 },

  summary: { marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: colors.lavender, gap: 8 },
  line: { flexDirection: "row", justifyContent: "space-between" },
  lineLabel: { fontSize: 14, color: colors.muted },
  lineValue: { fontSize: 14, fontWeight: "700", color: colors.ink },
  struck: { textDecorationLine: "line-through", color: colors.muted, fontWeight: "500" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#E0D3F2", paddingTop: 10, marginTop: 4 },
  totalLabel: { fontSize: 16, fontWeight: "800", color: colors.ink },
  totalValue: { fontSize: 18, fontWeight: "800", color: colors.ink },
});