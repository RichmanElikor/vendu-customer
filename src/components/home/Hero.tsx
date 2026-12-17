import { useMemo } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import MapView, { Circle, Marker, Polyline } from "./NativeMap";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../constants/vendu";

// The market photo behind the header (assets/images/market-hero.jpg).
const HERO_IMAGE: number | null = require("../../assets/images/market-hero.jpg");

const TOP_ROW = 48;
const TAG_H = 84;
const GAP = 12;
const BOTTOM = 18;
const MAP_MIN = 54;

// Port Harcourt. Used only when we have no coordinates at all.
const DEFAULT_REGION = { latitude: 4.8156, longitude: 7.0498, latitudeDelta: 0.06, longitudeDelta: 0.06 };

type Point = { latitude: number; longitude: number };
export type MapMarket = Point & { id: string; name: string };

function regionFor(points: Point[]) {
  if (points.length === 0) return DEFAULT_REGION;
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.8, 0.015),
    longitudeDelta: Math.max((maxLng - minLng) * 1.8, 0.015),
  };
}

export function useHeroMetrics() {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const top = insets.top + 6 + TOP_ROW;
  // The window height can briefly read as tiny (or 0) while the app starts or comes
  // back from the background. Never let the map's full height drop below a sensible
  // size, so the scroll animations always run from a smaller number to a bigger one.
  const mapMax = Math.max(MAP_MIN + 80, Math.round(height * 0.225));
  const heroMax = top + TAG_H + GAP + mapMax + BOTTOM;
  const range = TAG_H + (mapMax - MAP_MIN);
  return { top, mapMax, heroMax, range };
}

type Props = {
  scrollY: Animated.Value;
  address: string;
  markets: MapMarket[];
  customer: Point | null;
  showRoute: boolean;
  tagline: string;
  headline: string;
  statusChip?: string | null;
  collapsedText?: string | null;
  onAddressPress: () => void;
  onBellPress: () => void;
  onProfilePress: () => void;
  onLocatePress: () => void;
  onExpandPress: () => void;
};

export default function Hero({
  scrollY,
  address,
  markets,
  customer,
  showRoute,
  tagline,
  headline,
  statusChip,
  collapsedText,
  onAddressPress,
  onBellPress,
  onProfilePress,
  onLocatePress,
  onExpandPress,
}: Props) {
  const { top, mapMax, range } = useHeroMetrics();
  const padTop = top - TOP_ROW;

  const points = [...(customer ? [customer] : []), ...markets];
  const pointsKey = points.map((p) => `${p.latitude},${p.longitude}`).join("|");
  const region = useMemo(() => regionFor(points), [pointsKey]);

  const tagHeight = scrollY.interpolate({ inputRange: [0, TAG_H], outputRange: [TAG_H, 0], extrapolate: "clamp" });
  const tagOpacity = scrollY.interpolate({ inputRange: [0, TAG_H * 0.7], outputRange: [1, 0], extrapolate: "clamp" });
  const mapHeight = scrollY.interpolate({ inputRange: [TAG_H, range], outputRange: [mapMax, MAP_MIN], extrapolate: "clamp" });
  const expandedOpacity = scrollY.interpolate({ inputRange: [TAG_H, TAG_H + 50], outputRange: [1, 0], extrapolate: "clamp" });
  const collapsedOpacity = scrollY.interpolate({ inputRange: [range - 40, range], outputRange: [0, 1], extrapolate: "clamp" });
  // keeps the middle of the map visible while the card shrinks
  const mapShift = Animated.divide(Animated.subtract(mapHeight, mapMax), 2);

  const collapsedLabel =
    collapsedText ??
    (statusChip
      ? statusChip
      : markets.length > 0
      ? `${markets.length} market${markets.length === 1 ? "" : "s"} nearby`
      : "Markets nearby");

  return (
    <View style={[styles.hero, { paddingTop: padTop }]}>
      {HERO_IMAGE ? (
        <>
          <Image source={HERO_IMAGE} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" priority="high" />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(42,15,79,0.68)" }]} />
        </>
      ) : null}

      <View style={styles.topRow}>
        <Pressable style={styles.address} onPress={onAddressPress} accessibilityLabel="Change delivery address">
          <Ionicons name="location" size={22} color="#fff" />
          <Text style={styles.addressText} numberOfLines={1}>
            {address}
          </Text>
          <Ionicons name="chevron-down" size={16} color="#fff" />
        </Pressable>
        <Pressable style={styles.iconBtn} onPress={onBellPress} accessibilityLabel="Notifications">
          <Ionicons name="notifications-outline" size={20} color="#fff" />
        </Pressable>
        <Pressable style={styles.iconBtn} onPress={onProfilePress} accessibilityLabel="Profile">
          <Ionicons name="person-outline" size={20} color="#fff" />
        </Pressable>
      </View>

      <Animated.View style={{ height: tagHeight, opacity: tagOpacity, overflow: "hidden", paddingHorizontal: 22, paddingTop: 6 }}>
        <Text style={styles.tagline}>{tagline}</Text>
        <Text style={styles.headline}>{headline}</Text>
      </Animated.View>

      <Animated.View style={[styles.mapCard, { height: mapHeight, marginTop: GAP }]}>
        <Animated.View
          pointerEvents="none"
          style={{ position: "absolute", left: 0, right: 0, top: 0, height: mapMax, transform: [{ translateY: mapShift }] }}>
          <MapView
            style={StyleSheet.absoluteFill}
            region={region}
            mapType={Platform.OS === "ios" ? "mutedStandard" : "standard"}
            scrollEnabled={false}
            zoomEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            showsCompass={false}
            showsScale={false}
            toolbarEnabled={false}>
            {customer ? (
              <Circle
                center={customer}
                radius={350}
                fillColor="rgba(106,43,184,0.14)"
                strokeColor="rgba(106,43,184,0.35)"
                strokeWidth={1}
              />
            ) : null}

            {showRoute && customer && markets[0] ? (
              <Polyline
                coordinates={[
                  { latitude: markets[0].latitude, longitude: markets[0].longitude },
                  customer,
                ]}
                strokeColor={colors.purple}
                strokeWidth={4}
              />
            ) : null}

            {markets.map((m) => (
              <Marker key={m.id} coordinate={{ latitude: m.latitude, longitude: m.longitude }} anchor={{ x: 0.5, y: 1 }}>
                <View style={styles.marketPin}>
                  <View style={styles.chipIcon}>
                    <Ionicons name="cart" size={12} color="#fff" />
                  </View>
                  <Text style={styles.chipText} numberOfLines={1}>
                    {m.name}
                  </Text>
                </View>
              </Marker>
            ))}

            {customer ? (
              <Marker coordinate={customer} anchor={{ x: 0.5, y: 0.5 }}>
                <View style={styles.dotRing}>
                  <View style={styles.dot} />
                </View>
              </Marker>
            ) : null}
          </MapView>
        </Animated.View>

        <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { opacity: expandedOpacity }]}>
          {statusChip ? (
            <View style={styles.etaChip}>
              <Ionicons name="bicycle" size={14} color="#fff" />
              <Text style={styles.etaText}>{statusChip}</Text>
            </View>
          ) : null}
          <Pressable style={styles.locateBtn} onPress={onLocatePress} accessibilityLabel="Change location">
            <Ionicons name="locate-outline" size={18} color={colors.purpleDark} />
          </Pressable>
        </Animated.View>

        <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { opacity: collapsedOpacity }]}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>{collapsedLabel}</Text>
          </View>
          <Pressable style={styles.expandBtn} onPress={onExpandPress} accessibilityLabel="Expand map">
            <Ionicons name="expand-outline" size={18} color={colors.purpleDark} />
          </Pressable>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: colors.heroBg,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    overflow: "hidden",
    paddingBottom: BOTTOM,
  },
  topRow: { flexDirection: "row", alignItems: "center", height: TOP_ROW, paddingHorizontal: 22, gap: 10 },
  address: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  addressText: { flexShrink: 1, color: "#fff", fontSize: 16, fontWeight: "700" },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  tagline: { color: "rgba(255,255,255,0.88)", fontSize: 13, marginBottom: 3 },
  headline: { color: "#fff", fontSize: 24, lineHeight: 28, fontWeight: "800" },
  mapCard: {
    marginHorizontal: 22,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: "#fff",
    backgroundColor: colors.mapBg,
    overflow: "hidden",
  },
  marketPin: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 10,
    maxWidth: 170,
  },
  chipIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: 12, fontWeight: "700", color: colors.ink, flexShrink: 1 },
  dotRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(75,26,135,0.25)",
  },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.purple },
  etaChip: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.purple,
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  etaText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  locateBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    position: "absolute",
    left: 10,
    top: "50%",
    marginTop: -15,
    backgroundColor: "#fff",
    borderRadius: 15,
    paddingHorizontal: 12,
    height: 30,
    justifyContent: "center",
  },
  pillText: { fontSize: 12, fontWeight: "700", color: colors.ink },
  expandBtn: {
    position: "absolute",
    right: 10,
    top: "50%",
    marginTop: -17,
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
});