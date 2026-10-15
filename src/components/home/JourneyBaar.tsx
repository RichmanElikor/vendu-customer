import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../constants/vendu";

type Props = { label: string; progress: number; onPress: () => void };

export default function JourneyBar({ label, progress, onPress }: Props) {
  const pct = Math.max(0.04, Math.min(1, progress));

  return (
    <Pressable
      onPress={onPress}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${label}. Tap to see your delivery`}>
      <View style={styles.top}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.hint}>
          <Text style={styles.hintText}>See delivery</Text>
          <Ionicons name="chevron-up" size={14} color={colors.purple} />
        </View>
      </View>

      <View style={styles.lane}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct * 100}%` }]} />
        </View>
        <View style={[styles.rider, { left: `${pct * 100}%` }]}>
          <Ionicons name="bicycle" size={15} color="#fff" />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.lavender, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { fontSize: 15, fontWeight: "800", color: colors.ink },
  hint: { flexDirection: "row", alignItems: "center", gap: 2 },
  hintText: { fontSize: 12, fontWeight: "700", color: colors.purple },
  lane: { height: 28, marginTop: 8, marginHorizontal: 14 },
  track: { position: "absolute", top: 10, left: 0, right: 0, height: 8, borderRadius: 4, backgroundColor: "#D9CCF0", overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.purple },
  rider: {
    position: "absolute",
    top: 0,
    width: 28,
    height: 28,
    marginLeft: -14,
    borderRadius: 14,
    backgroundColor: colors.purple,
    borderWidth: 3,
    borderColor: colors.lavender,
    alignItems: "center",
    justifyContent: "center",
  },
});