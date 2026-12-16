import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BottomSheet } from "../BottomSheet";
import { colors } from "../../constants/vendu";

// Opened from the reload button on checkout: search again for the vendor or the rider.
//  - Vendor: another vendor for the same cart. If they're in a different market, the
//    rider is matched again near that market and the delivery fee is recalculated.
//  - Rider: the next nearest free rider to the same market. Prices don't change.
export function ReloadChoiceSheet({
  visible,
  onClose,
  onVendor,
  onRider,
  vendorsLeft,
  ridersLeft,
  hasRider,
}: {
  visible: boolean;
  onClose: () => void;
  onVendor: () => void;
  onRider: () => void;
  vendorsLeft: number | null;
  ridersLeft: number | null;
  hasRider: boolean;
}) {
  const noVendors = vendorsLeft === 0;
  const noRiders = hasRider && ridersLeft === 0;
  return (
    <BottomSheet visible={visible} onClose={onClose} ratio={0.42}>
      <Text style={styles.title}>Search again</Text>
      <Text style={styles.sub}>Choose what you'd like to change.</Text>

      <Option
        icon="storefront-outline"
        title="Another vendor"
        detail={
          noVendors
            ? "You've compared the most vendors for this checkout"
            : `Prices and the delivery fee can change${vendorsLeft != null ? ` · ${vendorsLeft} left` : ""}`
        }
        disabled={noVendors}
        onPress={onVendor}
      />
      <Option
        icon="bicycle-outline"
        title={hasRider ? "Another rider" : "Find a rider"}
        detail={
          noRiders
            ? "You've changed riders the most times for this checkout"
            : hasRider
              ? `Same vendor and prices${ridersLeft != null ? ` · ${ridersLeft} left` : ""}`
              : "Look again for a free rider near the market"
        }
        disabled={noRiders}
        onPress={onRider}
      />
    </BottomSheet>
  );
}

function Option({
  icon,
  title,
  detail,
  disabled,
  onPress,
}: {
  icon: any;
  title: string;
  detail: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.row, disabled && { opacity: 0.45 }]} onPress={onPress} disabled={disabled}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={22} color={colors.purple} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.name}>{title}</Text>
        <Text style={styles.meta}>{detail}</Text>
      </View>
      <Ionicons name="reload" size={20} color={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "800", color: colors.ink, paddingHorizontal: 6 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 2, marginBottom: 14, paddingHorizontal: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    marginBottom: 10,
  },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 16, fontWeight: "800", color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },
});