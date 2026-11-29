import { memo, ReactNode, useState } from "react";
import { LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Image } from "expo-image";

// Shared pieces of the "ticket" card used on checkout, payment and confirmation.
export const TICKET_BG = require("../../assets/images/market-hero.jpg");
export const TICKET_OVERLAY = "rgba(28, 10, 44, 0.55)"; // darkens the market photo
export const NOTCH = 16; // radius of the round cut-outs
export const GAP = 18; // space above and below each dashed line

export type Box = { x: number; y: number; width: number; height: number };

// Full-screen market photo with the dark overlay, replacing the deprecated
// ImageBackground. expo-image decodes the photo once and reuses it for the
// cut-outs below, which keeps the screen fast.
export function TicketBackground({
  children,
  style,
  onLayout,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  return (
    <View style={[styles.screen, style]} onLayout={onLayout}>
      <Image source={TICKET_BG} contentFit="cover" cachePolicy="memory-disk" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: TICKET_OVERLAY }]} />
      {children}
    </View>
  );
}

// Dashed line across the card, drawn as small bars (dashed single-side
// borders don't render reliably on Android and iOS).
export const Dashes = memo(function Dashes() {
  const [width, setWidth] = useState(0);
  const count = Math.floor(width / 9);
  return (
    <View style={styles.divider} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.dash} />
      ))}
    </View>
  );
});

// A round cut-out on the card edge showing the same photo as the screen
// behind it, lined up exactly, so it looks like a real hole in the ticket.
// card: the card's position on screen. screen: the full screen size.
export const Notch = memo(function Notch({
  side,
  centerY,
  card,
  screen,
}: {
  side: "left" | "right";
  centerY: number;
  card: Box;
  screen: { width: number; height: number };
}) {
  const left = side === "left" ? -NOTCH : card.width - NOTCH;
  const top = centerY - NOTCH;
  return (
    <View pointerEvents="none" style={[styles.notch, { left, top }]}>
      <Image
        source={TICKET_BG}
        contentFit="cover"
        cachePolicy="memory-disk"
        style={{ position: "absolute", left: -(card.x + left), top: -(card.y + top), width: screen.width, height: screen.height }}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: TICKET_OVERLAY }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#1C0A2C" },
  divider: {
    marginVertical: GAP,
    marginHorizontal: -8,
    height: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    overflow: "hidden",
  },
  dash: { width: 5, height: 1, backgroundColor: "#D9D0E6" },
  notch: { position: "absolute", width: NOTCH * 2, height: NOTCH * 2, borderRadius: NOTCH, overflow: "hidden" },
});