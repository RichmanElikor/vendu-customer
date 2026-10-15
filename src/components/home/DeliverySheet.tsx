import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, formatNaira } from "../../constants/vendu";

export type SheetItem = { id: string; name: string; qty: number; total: number };

type Props = {
  visible: boolean;
  onClose: () => void;
  headline: string;
  steps: string[];
  done: number; // how many steps are complete
  items: SheetItem[];
};

export default function DeliverySheet({ visible, onClose, headline, steps, done, items }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <View style={styles.handle} />

        <View style={styles.header}>
          <Text style={styles.headline}>{headline}</Text>
          <Pressable style={styles.closeBtn} onPress={onClose} accessibilityLabel="Close">
            <Ionicons name="close" size={18} color={colors.purpleDark} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.timeline}>
            {steps.map((label, i) => {
              const reached = i < done;
              const current = i === done - 1;
              return (
                <View key={label} style={styles.stepRow}>
                  <View style={styles.stepLeft}>
                    <View style={[styles.dot, reached && styles.dotOn]}>
                      {reached ? <Ionicons name="checkmark" size={13} color="#fff" /> : null}
                    </View>
                    {i < steps.length - 1 ? <View style={[styles.link, i < done - 1 && styles.linkOn]} /> : null}
                  </View>
                  <Text style={[styles.stepLabel, current && styles.stepLabelOn, !reached && styles.stepLabelOff]}>{label}</Text>
                </View>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>In this delivery</Text>
          {items.map((item, i) => (
            <View key={item.id} style={[styles.itemRow, i < items.length - 1 && styles.itemDivider]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemSub}>Qty {item.qty}</Text>
              </View>
              <Text style={styles.itemPrice}>{formatNaira(item.total)}</Text>
            </View>
          ))}
          <View style={{ height: 24 }} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(20,8,40,0.45)" },
  sheet: {
    maxHeight: "78%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 12 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  headline: { fontSize: 20, fontWeight: "800", color: colors.ink, flex: 1 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.lavender, alignItems: "center", justifyContent: "center" },

  timeline: { marginBottom: 6 },
  stepRow: { flexDirection: "row", gap: 12, minHeight: 42 },
  stepLeft: { alignItems: "center", width: 22 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff", borderWidth: 2, borderColor: "#D9CCF0", alignItems: "center", justifyContent: "center" },
  dotOn: { backgroundColor: colors.purple, borderColor: colors.purple },
  link: { flex: 1, width: 3, backgroundColor: "#D9CCF0", marginVertical: 2 },
  linkOn: { backgroundColor: colors.purple },
  stepLabel: { fontSize: 15, color: colors.ink, paddingTop: 1 },
  stepLabelOn: { fontWeight: "800" },
  stepLabelOff: { color: colors.muted },

  sectionTitle: { fontSize: 18, fontWeight: "800", color: colors.ink, marginTop: 12, marginBottom: 6 },
  itemRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, gap: 12 },
  itemDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  itemName: { fontSize: 15, fontWeight: "700", color: colors.ink },
  itemSub: { fontSize: 13, color: colors.muted, marginTop: 1 },
  itemPrice: { fontSize: 14, fontWeight: "800", color: colors.ink },
});