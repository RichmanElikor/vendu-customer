import { memo, useEffect, useMemo, useRef, useState } from "react";
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { colors, formatNaira, formatQty } from "../../constants/vendu";
import { Product, Unit } from "../../api/catalog";

// One product card. Tapping it opens the unit + quantity picker with
// "Add to cart" underneath. Used on the home page and the order page.

const ROW_H = 30; // height of one line in the picker
const MAX_QTY = 30;

/* Wheel: a small vertical picker. 3 lines visible, the middle one is selected. */
type WheelRow = { key: string; text: string };

function Wheel({
  rows,
  index,
  onChange,
  align,
}: {
  rows: WheelRow[];
  index: number;
  onChange: (i: number) => void;
  align: "flex-start" | "flex-end";
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [live, setLive] = useState(index);

  useEffect(() => {
    const t = setTimeout(() => ref.current?.scrollTo({ y: index * ROW_H, animated: false }), 0);
    return () => {
      clearTimeout(t);
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    const i = Math.max(0, Math.min(rows.length - 1, Math.round(y / ROW_H)));
    if (i !== live) setLive(i);
    // When scrolling pauses, snap to the nearest line and save the choice.
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      ref.current?.scrollTo({ y: i * ROW_H, animated: true });
      onChange(i);
    }, 110);
  }

  return (
    <View style={styles.wheel}>
      <View pointerEvents="none" style={styles.wheelBand} />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        snapToInterval={ROW_H}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={handleScroll}
        contentContainerStyle={{ paddingVertical: ROW_H }}>
        {rows.map((r, i) => {
          const d = Math.abs(i - live);
          return (
            <Pressable
              key={r.key}
              onPress={() => {
                setLive(i);
                ref.current?.scrollTo({ y: i * ROW_H, animated: true });
                onChange(i);
              }}
              style={[styles.wheelRow, { alignItems: align }]}>
              <Text
                numberOfLines={1}
                style={[styles.wheelText, d === 0 ? styles.wheelTextOn : { opacity: d === 1 ? 0.4 : 0.12 }]}>
                {r.text}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* The small white box under a product: unit (left), quantity (right), Add to cart. */
function UnitPicker({ product, onAdd }: { product: Product; onAdd: (unit: Unit, qty: number) => void }) {
  const [unitIdx, setUnitIdx] = useState(0);
  const [qtyIdx, setQtyIdx] = useState(0);

  const unit = product.units[unitIdx];
  const qty = (qtyIdx + 1) * 0.5; // 0.5, 1, 1.5, 2 ...

  const unitRows = useMemo(
    () => product.units.map((u) => ({ key: u.id, text: u.detail ? `${u.label} · ${u.detail}` : u.label })),
    [product]
  );
  const qtyRows = useMemo(
    () =>
      Array.from({ length: MAX_QTY * 2 }, (_, i) => {
        const q = (i + 1) * 0.5;
        return { key: String(q), text: formatQty(q) };
      }),
    []
  );

  return (
    <View style={styles.popover}>
      <View style={styles.notch} />
      <View style={styles.popRow}>
        <View style={{ flex: 1 }}>
          <Wheel rows={unitRows} index={unitIdx} onChange={setUnitIdx} align="flex-start" />
        </View>
        <View style={{ width: 50 }}>
          <Wheel rows={qtyRows} index={qtyIdx} onChange={setQtyIdx} align="flex-end" />
        </View>
        <Pressable style={styles.addBtn} onPress={() => onAdd(unit, qty)}>
          <Text style={styles.addBtnLabel}>Add to cart</Text>
          <Text style={styles.addBtnPrice}>{formatNaira(unit.price * qty, false)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Product photo, cached on the phone after the first download.
export function ProductThumb({ name, imageUrl, size = 64 }: { name: string; imageUrl?: string | null; size?: number }) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (imageUrl) {
    return (
      <Image
        source={{ uri: imageUrl }}
        style={[box, styles.thumbFallback]}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={120}
        recyclingKey={imageUrl}
      />
    );
  }
  return (
    <View style={[box, styles.thumbFallback]}>
      <Text style={styles.thumbLetter}>{name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

export const ProductItem = memo(function ProductItem({
  product,
  open,
  onToggle,
  onAdd,
}: {
  product: Product;
  open: boolean;
  onToggle: (id: string) => void;
  onAdd: (product: Product, unit: Unit, qty: number) => void;
}) {
  const first = product.units[0];
  return (
    <View>
      <Pressable onPress={() => onToggle(product.id)} style={[styles.card, open && styles.cardOpen]}>
        <ProductThumb name={product.name} imageUrl={product.imageUrl} />
        <View style={{ flex: 1 }}>
          <Text style={styles.cardName} numberOfLines={1}>
            {product.name}
          </Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            1 {first.label.toLowerCase()}
            {first.detail ? ` · ${first.detail}` : ""}
          </Text>
        </View>
        <Text style={styles.cardPrice}>{formatNaira(first.price, false)}</Text>
      </Pressable>
      {open ? <UnitPicker key={product.id} product={product} onAdd={(unit, qty) => onAdd(product, unit, qty)} /> : null}
    </View>
  );
});

const shadow = {
  shadowColor: colors.purple,
  shadowOpacity: 0.25,
  shadowRadius: 16,
  elevation: 8,
};

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: 12,
    borderWidth: 2,
    borderColor: "transparent",
  },
  cardOpen: { borderColor: colors.purple },
  thumbFallback: { backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  thumbLetter: { fontSize: 22, fontWeight: "800", color: colors.purple },
  cardName: { fontSize: 18, fontWeight: "800", color: colors.ink },
  cardSub: { fontSize: 14, color: colors.muted, marginTop: 4 },
  cardPrice: { fontSize: 16, fontWeight: "800", color: colors.purple },

  popover: {
    alignSelf: "flex-end",
    width: "92%",
    marginTop: 10,
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 8,
    ...shadow,
  },
  notch: {
    position: "absolute",
    top: -6,
    right: 44,
    width: 14,
    height: 14,
    backgroundColor: colors.white,
    transform: [{ rotate: "45deg" }],
  },
  popRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  wheel: { height: ROW_H * 3, overflow: "hidden" },
  wheelBand: {
    position: "absolute",
    top: ROW_H,
    left: 0,
    right: 0,
    height: ROW_H,
    borderRadius: 10,
    backgroundColor: colors.lavender,
  },
  wheelRow: { height: ROW_H, justifyContent: "center", paddingHorizontal: 8 },
  wheelText: { fontSize: 14, fontWeight: "600", color: colors.ink },
  wheelTextOn: { fontSize: 15, fontWeight: "800" },
  addBtn: {
    width: 104,
    height: ROW_H * 3,
    borderRadius: 14,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  addBtnLabel: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontWeight: "700" },
  addBtnPrice: { color: colors.white, fontSize: 16, fontWeight: "800", marginTop: 2 },
});