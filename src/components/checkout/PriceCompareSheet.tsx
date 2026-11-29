import { ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "../BottomSheet";
import { CartItem } from "../../context/CartContext";
import { CustomerQuote } from "../../api/payments";
import { ProductThumb } from "../products/ProductItem";
import { colors, formatNaira, formatQty } from "../../constants/vendu";

// Opened from the bag icon (or the market name) on checkout.
// Every cart line shows Vendu's estimated price slashed and dimmed,
// then the vendor's actual price, so the customer can compare.
export function PriceCompareSheet({
  visible,
  onClose,
  items,
  quote,
}: {
  visible: boolean;
  onClose: () => void;
  items: CartItem[];
  quote: CustomerQuote | null;
}) {
  const lineFor = (unitId: string) => quote?.lines.find((l) => l.unitId === unitId) ?? null;
  const estimateTotal = quote?.estimateTotal ?? items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return (
    <BottomSheet visible={visible} onClose={onClose} ratio={0.72}>
      <Text style={styles.title}>Your cart</Text>
      <Text style={styles.sub}>{quote ? `${quote.vendor.name} · ${quote.market.name}` : "Finding vendor prices…"}</Text>

      <View style={styles.legend}>
        <Text style={styles.legendEstimate}>Vendu estimate</Text>
        <Text style={styles.legendVendor}>Vendor's price</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
        {items.map((item, i) => {
          const line = lineFor(item.unitId);
          const estimateLine = (line?.estimatePrice ?? item.price) * item.quantity;
          const vendorLine = line ? line.lineTotal : null;

          return (
            <View key={item.unitId} style={[styles.row, i < items.length - 1 && styles.rowDivider]}>
              <ProductThumb name={item.name} imageUrl={line?.imageUrl} size={46} />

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
                <Text style={styles.estimate}>{formatNaira(estimateLine)}</Text>
                <Text style={styles.vendorPrice}>{vendorLine != null ? formatNaira(vendorLine) : "…"}</Text>
              </View>
            </View>
          );
        })}

        <View style={styles.summary}>
          <View style={styles.line}>
            <Text style={styles.lineLabel}>Vendu estimate</Text>
            <Text style={[styles.lineValue, styles.struck]}>{formatNaira(estimateTotal)}</Text>
          </View>
          <View style={[styles.line, styles.totalRow]}>
            <Text style={styles.totalLabel}>Vendor's price</Text>
            <Text style={styles.totalValue}>{quote ? formatNaira(quote.subtotal) : "…"}</Text>
          </View>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "800", color: colors.ink, paddingHorizontal: 6 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 2, marginBottom: 10, paddingHorizontal: 6 },

  legend: { flexDirection: "row", justifyContent: "flex-end", gap: 12, paddingHorizontal: 6, marginBottom: 4 },
  legendEstimate: { fontSize: 12, color: colors.muted, opacity: 0.6, textDecorationLine: "line-through" },
  legendVendor: { fontSize: 12, fontWeight: "800", color: colors.ink },

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 6 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  name: { fontSize: 16, fontWeight: "700", color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },

  prices: { flexDirection: "row", alignItems: "center", gap: 10 },
  estimate: { fontSize: 13, color: colors.muted, opacity: 0.6, textDecorationLine: "line-through" },
  vendorPrice: { fontSize: 15, fontWeight: "800", color: colors.ink, minWidth: 64, textAlign: "right" },

  summary: { marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: colors.lavender, gap: 8 },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  lineLabel: { fontSize: 14, color: colors.muted },
  lineValue: { fontSize: 14, fontWeight: "700", color: colors.ink },
  struck: { textDecorationLine: "line-through", color: colors.muted, opacity: 0.6, fontWeight: "500" },
  totalRow: { borderTopWidth: 1, borderTopColor: "#E0D3F2", paddingTop: 10, marginTop: 4 },
  totalLabel: { fontSize: 16, fontWeight: "800", color: colors.ink },
  totalValue: { fontSize: 18, fontWeight: "800", color: colors.ink },
});