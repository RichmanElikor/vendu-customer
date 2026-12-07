import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BottomSheet } from "../BottomSheet";
import { CartItem } from "../../context/CartContext";
import { CustomerQuote } from "../../api/payments";
import { ProductThumb } from "../products/ProductItem";
import { colors, formatNaira, formatQty } from "../../constants/vendu";

export const NOT_AVAILABLE_MESSAGE = "Products not completely available, reload to search for Vendor";

// Opened from the bag icon (or the market name) on checkout.
// Each cart item: Vendu's estimate slashed and dimmed, then the vendor's actual price.
//  - loading: the vendor's prices are being read for the current cart; the Vendu
//    estimates show straight away and the vendor column shows a spinner.
//  - missingUnitIds: items this vendor doesn't have; shown as "Not available",
//    with the message and a Reload button (search another vendor).
//  - quote: null while the vendor can't supply the edited cart (no vendor prices then).
//  - onEdit: the pencil at the top right; opens the order page to change the cart.
export function PriceCompareSheet({
  visible,
  onClose,
  items,
  quote,
  loading,
  missingUnitIds,
  vendorName,
  onEdit,
  onReload,
  reloadDisabled,
}: {
  visible: boolean;
  onClose: () => void;
  items: CartItem[];
  quote: CustomerQuote | null;
  loading: boolean;
  missingUnitIds: string[];
  vendorName: string | null;
  onEdit: () => void;
  onReload: () => void;
  reloadDisabled?: boolean;
}) {
  const lineFor = (unitId: string) => (loading ? null : quote?.lines.find((l) => l.unitId === unitId) ?? null);
  const missing = new Set(missingUnitIds);
  const notAvailable = !loading && missing.size > 0;

  // Vendu estimate for the items being compared (everything the vendor has; the whole cart while loading).
  const compared = items.filter((i) => !(notAvailable && missing.has(i.unitId)));
  const estimateTotal = compared.reduce((sum, i) => {
    const line = lineFor(i.unitId);
    return sum + (line?.estimatePrice ?? i.price) * i.quantity;
  }, 0);
  // quote is null when this vendor can't supply the edited cart: no vendor total then.
  const vendorTotal = !loading && quote ? quote.subtotal : null;

  return (
    <BottomSheet visible={visible} onClose={onClose} ratio={0.74}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Your cart</Text>
          <Text style={styles.sub} numberOfLines={1}>
            {vendorName ? `${vendorName}${quote ? ` · ${quote.market.name}` : ""}` : "Finding vendor prices…"}
          </Text>
        </View>
        <Pressable style={styles.editBtn} onPress={onEdit} accessibilityLabel="Edit your cart" hitSlop={6}>
          <Ionicons name="create-outline" size={18} color={colors.purple} />
          <Text style={styles.editText}>Edit</Text>
        </Pressable>
      </View>

      {notAvailable ? (
        <View style={styles.banner}>
          <Ionicons name="alert-circle" size={18} color="#8A4B00" />
          <Text style={styles.bannerText}>{NOT_AVAILABLE_MESSAGE}</Text>
          <Pressable
            style={[styles.reloadBtn, reloadDisabled && { opacity: 0.5 }]}
            onPress={onReload}
            disabled={reloadDisabled}
            accessibilityLabel="Search for another vendor">
            <Ionicons name="reload" size={16} color={colors.white} />
            <Text style={styles.reloadText}>Reload</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.legend}>
        <Text style={styles.legendEstimate}>Vendu estimate</Text>
        <Text style={styles.legendVendor}>Vendor's price</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
        {items.map((item, i) => {
          const line = lineFor(item.unitId);
          const isMissing = notAvailable && missing.has(item.unitId);
          const estimateLine = (line?.estimatePrice ?? item.price) * item.quantity;

          return (
            <View key={item.unitId} style={[styles.row, i < items.length - 1 && styles.rowDivider, isMissing && { opacity: 0.55 }]}>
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
                <View style={styles.vendorCell}>
                  {loading ? (
                    <ActivityIndicator size="small" color={colors.purple} />
                  ) : isMissing ? (
                    <Text style={styles.missingText}>Not available</Text>
                  ) : line ? (
                    <Text style={styles.vendorPrice}>{formatNaira(line.lineTotal)}</Text>
                  ) : (
                    <Text style={styles.vendorPrice}>—</Text>
                  )}
                </View>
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
            {loading ? (
              <ActivityIndicator color={colors.purple} />
            ) : (
              <Text style={styles.totalValue}>{vendorTotal != null ? formatNaira(vendorTotal) : "—"}</Text>
            )}
          </View>
          {notAvailable && vendorTotal != null ? (
            <Text style={styles.summaryNote}>Items marked "Not available" are not in this price.</Text>
          ) : null}
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 6, marginBottom: 10 },
  title: { fontSize: 22, fontWeight: "800", color: colors.ink },
  sub: { fontSize: 14, color: colors.muted, marginTop: 2 },
  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: colors.lavender,
  },
  editText: { fontSize: 14, fontWeight: "800", color: colors.purple },

  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF4E0",
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
  },
  bannerText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#8A4B00" },
  reloadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.purple,
  },
  reloadText: { color: colors.white, fontSize: 13, fontWeight: "800" },

  legend: { flexDirection: "row", justifyContent: "flex-end", gap: 12, paddingHorizontal: 6, marginBottom: 4 },
  legendEstimate: { fontSize: 12, color: colors.muted, opacity: 0.6, textDecorationLine: "line-through" },
  legendVendor: { fontSize: 12, fontWeight: "800", color: colors.ink },

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 6 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  name: { fontSize: 16, fontWeight: "700", color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },

  prices: { flexDirection: "row", alignItems: "center", gap: 10 },
  estimate: { fontSize: 13, color: colors.muted, opacity: 0.6, textDecorationLine: "line-through" },
  vendorCell: { minWidth: 72, alignItems: "flex-end" },
  vendorPrice: { fontSize: 15, fontWeight: "800", color: colors.ink, textAlign: "right" },
  missingText: { fontSize: 12, fontWeight: "800", color: "#B42318" },

  summary: { marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: colors.lavender, gap: 8 },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  lineLabel: { fontSize: 14, color: colors.muted },
  lineValue: { fontSize: 14, fontWeight: "700", color: colors.ink },
  struck: { textDecorationLine: "line-through", color: colors.muted, opacity: 0.6, fontWeight: "500" },
  totalRow: { borderTopWidth: 1, borderTopColor: "#E0D3F2", paddingTop: 10, marginTop: 4 },
  totalLabel: { fontSize: 16, fontWeight: "800", color: colors.ink },
  totalValue: { fontSize: 18, fontWeight: "800", color: colors.ink },
  summaryNote: { fontSize: 12, color: colors.muted },
});