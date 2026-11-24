import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BottomSheet } from "../BottomSheet";
import { Market } from "../../api/checkoutQuote";
import { colors } from "../../constants/vendu";

// Opened from the pencil beside the market name. Nearest markets first.
export function MarketPickerSheet({
  visible,
  onClose,
  markets,
  loading,
  currentId,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  markets: Market[];
  loading: boolean;
  currentId: string | null;
  onPick: (market: Market) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} ratio={0.55}>
      <Text style={styles.title}>Choose a market</Text>
      <Text style={styles.sub}>We'll find a vendor there who has your whole cart.</Text>

      {loading ? (
        <ActivityIndicator color={colors.purple} style={{ marginTop: 24 }} />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {markets.map((m) => {
            const on = m.id === currentId;
            return (
              <Pressable key={m.id} style={[styles.row, on && styles.rowOn]} onPress={() => onPick(m)}>
                <View style={[styles.icon, on && styles.iconOn]}>
                  <Ionicons name="storefront-outline" size={20} color={on ? colors.white : colors.purple} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{m.name}</Text>
                  {m.distanceKm != null ? <Text style={styles.meta}>{m.distanceKm} km away</Text> : null}
                </View>
                {on ? <Ionicons name="checkmark-circle" size={24} color={colors.purple} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "800", color: colors.ink, paddingHorizontal: 6 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 2, marginBottom: 14, paddingHorizontal: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, marginBottom: 8 },
  rowOn: { backgroundColor: colors.lavender },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  iconOn: { backgroundColor: colors.purple },
  name: { fontSize: 16, fontWeight: "700", color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },
});