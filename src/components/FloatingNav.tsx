import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../constants/vendu";

export default function FloatingNav({ onHomePress }: { onHomePress?: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 4 }]}>
      <Pressable style={styles.side} onPress={onHomePress} accessibilityLabel="Home">
        <Ionicons name="home-outline" size={28} color={colors.purple} />
      </Pressable>

      <Pressable style={styles.order} onPress={() => router.push("/order")}>
        <Text style={styles.orderText}>Order now</Text>
      </Pressable>

      <Pressable style={styles.side} onPress={() => router.push("/orders")} accessibilityLabel="Orders">
        <Ionicons name="clipboard-outline" size={28} color={colors.purple} />
      </Pressable>
    </View>
  );
}

const shadow = {
  shadowColor: colors.purple,
  shadowOpacity: 0.25,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 8 },
  elevation: 8,
};

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    zIndex: 30,
  },
  side: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
  },
  order: {
    width: 190,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
  },
  orderText: { color: colors.white, fontSize: 18, fontWeight: "800" },
});