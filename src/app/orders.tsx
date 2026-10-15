import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "../constants/vendu";

export default function OrdersStub() {
  const router = useRouter();
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Your orders</Text>
      <Text style={styles.sub}>This screen comes after the Order page.</Text>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.link}>Back</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 24 },
  title: { fontSize: 24, fontWeight: "800", color: colors.ink },
  sub: { fontSize: 15, color: colors.muted },
  link: { fontSize: 16, fontWeight: "700", color: colors.purple, marginTop: 12 },
});