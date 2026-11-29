import { ReactNode, useEffect, useRef, useState } from "react";
import {
  Animated,
  BackHandler,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../constants/vendu";

export function BottomSheet({
  visible,
  onClose,
  ratio = 0.76,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  ratio?: number; // how much of the screen the sheet covers
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const sheetH = Math.round(height * ratio);

  const [mounted, setMounted] = useState(visible);
  const slide = useRef(new Animated.Value(sheetH)).current; // 0 = fully open
  const drag = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(0)).current;

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
      slide.setValue(sheetH);
      Animated.parallel([
        Animated.timing(slide, { toValue: 0, duration: 260, useNativeDriver: false }),
        Animated.timing(dim, { toValue: 1, duration: 260, useNativeDriver: false }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(slide, { toValue: sheetH, duration: 220, useNativeDriver: false }),
        Animated.timing(dim, { toValue: 0, duration: 220, useNativeDriver: false }),
      ]).start(() => setMounted(false));
    }
  }, [visible]);

  // Android back button closes the sheet
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, [visible]);

  // Drag the handle down to close
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 110 || g.vy > 0.9) closeRef.current();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
      },
      onPanResponderTerminate: () =>
        Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start(),
    })
  ).current;

  if (!mounted) return null;

  return (
    <View style={styles.overlay}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: dim }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>

      <Animated.View
        style={[
          styles.sheet,
          {
            height: sheetH,
            paddingBottom: Math.max(insets.bottom, 12),
            transform: [{ translateY: Animated.add(slide, drag) }],
          },
        ]}>
        <View {...pan.panHandlers} style={styles.handleWrap}>
          <View style={styles.handle} />
        </View>
        <View style={{ flex: 1 }}>{children}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, elevation: 100 },
  dim: { backgroundColor: "rgba(0,0,0,0.42)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.white,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    paddingHorizontal: 16,
  },
  handleWrap: { alignItems: "center", paddingTop: 10, paddingBottom: 16 },
  handle: { width: 52, height: 5, borderRadius: 3, backgroundColor: "#D3CDE0" },
});