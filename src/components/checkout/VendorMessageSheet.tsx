import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BottomSheet } from "../BottomSheet";
import { colors } from "../../constants/vendu";

const QUICK_NOTES = ["Please pick fresh ones", "Call me before you pack", "Pack items separately", "No substitutes, please"];

// Opened from the chat icon beside the vendor's call icon.
// Frontend only for now: onSend hands the text back to the checkout screen.
export function VendorMessageSheet({
  visible,
  onClose,
  vendorName,
  initialText,
  onSend,
}: {
  visible: boolean;
  onClose: () => void;
  vendorName: string;
  initialText: string;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState(initialText);

  useEffect(() => {
    if (visible) setText(initialText);
  }, [visible, initialText]);

  const canSend = text.trim().length > 0;

  return (
    <BottomSheet visible={visible} onClose={onClose} ratio={0.6}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Text style={styles.title}>Message {vendorName}</Text>
        <Text style={styles.sub}>Your note goes to the vendor with your order.</Text>

        <View style={styles.chips}>
          {QUICK_NOTES.map((note) => (
            <Pressable
              key={note}
              style={styles.chip}
              onPress={() => setText((t) => (t.trim() ? `${t.trim()}. ${note}` : note))}>
              <Text style={styles.chipText}>{note}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          style={styles.input}
          placeholder="Type a message for the vendor"
          placeholderTextColor={colors.muted}
          multiline
          maxLength={300}
          value={text}
          onChangeText={setText}
        />
        <Text style={styles.counter}>{text.length}/300</Text>

        <Pressable
          style={[styles.send, !canSend && styles.sendOff]}
          disabled={!canSend}
          onPress={() => onSend(text.trim())}>
          <Ionicons name="send" size={18} color={colors.white} />
          <Text style={styles.sendText}>Send to vendor</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "800", color: colors.ink, paddingHorizontal: 6 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 2, marginBottom: 14, paddingHorizontal: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.lavender },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.purpleDark },
  input: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    padding: 14,
    fontSize: 15,
    color: colors.ink,
    textAlignVertical: "top",
  },
  counter: { alignSelf: "flex-end", fontSize: 12, color: colors.muted, marginTop: 6 },
  send: {
    marginTop: 14,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.purple,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  sendOff: { opacity: 0.45 },
  sendText: { color: colors.white, fontSize: 17, fontWeight: "800" },
});