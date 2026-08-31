import { useState } from "react";
import { View, Text, FlatList, Pressable, StyleSheet } from "react-native";
import { Link, Redirect, useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../context/LocationContext";
import { PLACEHOLDER_CATEGORIES } from "../constants/categories";

export default function HomeScreen() {
  const { user } = useAuth();
  const { deliveryAddress, isLoading } = useLocation();
  const router = useRouter();

  if (isLoading) {
    return null;
  }

  if (!deliveryAddress) {
    return <Redirect href="/address" />;
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.logo}>Vendu</Text>
        {!user && (
          <Link href="/login" style={styles.loginLink}>
            Log in
          </Link>
        )}
      </View>

      {/* Address bar */}
      <Pressable
        style={styles.addressBar}
        onPress={() => router.push("/address")}>
        <Text style={styles.pin}>📍</Text>
        <Text style={styles.addressText} numberOfLines={1}>
          {deliveryAddress.address}
        </Text>
        <Text style={styles.chevron}>⌄</Text>
      </Pressable>

      {/* Simple static banner */}
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Your market, delivered fast</Text>
        <Text style={styles.bannerSubtitle}>
          Fresh products from trusted vendors in your local markets.
        </Text>
        <Pressable style={styles.bannerButton} onPress={() => router.push("/explore")}>
          <Text style={styles.bannerButtonText}>Shop Now →</Text>
        </Pressable>
      </View>

      {/* Categories */}
      <Text style={styles.sectionTitle}>Shop by category</Text>
      <FlatList
        data={PLACEHOLDER_CATEGORIES}
        keyExtractor={(item) => item.id}
        numColumns={3}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <Link
            href={`/category/${encodeURIComponent(item.name)}`}
            asChild
            style={{ flex: 1 }}>
            <Pressable style={styles.catCard}>
              <Text style={styles.catEmoji}>{item.emoji}</Text>
              <Text style={styles.catName}>{item.name}</Text>
            </Pressable>
          </Link>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 60, paddingHorizontal: 16 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  logo: { fontSize: 26, fontWeight: "bold" },
  loginLink: { color: "#e2672a", fontWeight: "600" },

  addressBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e5e5e5",
    padding: 14,
    marginBottom: 20,
    gap: 8,
  },
  pin: { fontSize: 16 },
  addressText: { flex: 1, fontSize: 15, fontWeight: "500" },
  chevron: { fontSize: 16, color: "#888" },

  banner: {
    backgroundColor: "#f9e9b0",
    borderRadius: 18,
    padding: 20,
    marginBottom: 24,
  },
  bannerTitle: { fontSize: 20, fontWeight: "800", marginBottom: 6 },
  bannerSubtitle: { color: "#555", marginBottom: 16, lineHeight: 20 },
  bannerButton: {
    backgroundColor: "#5b2ca0",
    alignSelf: "flex-start",
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  bannerButtonText: { color: "#fff", fontWeight: "700" },

  sectionTitle: { fontSize: 16, fontWeight: "700", marginBottom: 12 },
  catCard: {
    flex: 1,
    backgroundColor: "#f4ece3",
    borderRadius: 14,
    padding: 14,
    minHeight: 90,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  catEmoji: { fontSize: 28 },
  catName: { fontWeight: "700", fontSize: 12, textAlign: "center" },
});