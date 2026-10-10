import { useState, useEffect } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { Link, Redirect, useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../context/LocationContext";
import { apiRequest } from "../api/client";

type Category = { name: string; emoji: string };

// Simple emoji lookup so category cards still look friendly —
// falls back to a generic icon for anything not listed here.
const CATEGORY_EMOJIS: Record<string, string> = {
  Dairy: "🥛",
  Produce: "🥬",
  Meat: "🍗",
  Grains: "🌾",
  Beverages: "🥤",
  Snacks: "🍪",
};

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const { deliveryAddress, isLoading: locationLoading } = useLocation();
  const router = useRouter();

  const [categories, setCategories] = useState<Category[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");

  useEffect(() => {
    if (!deliveryAddress) return;

    (async () => {
      try {
        const products = await apiRequest("/products/catalog");
        const uniqueNames = [...new Set(products.map((p: any) => p.category))] as string[];
        setCategories(
          uniqueNames.map((name) => ({ name, emoji: CATEGORY_EMOJIS[name] || "🛒" }))
        );
      } catch (err: any) {
        setCatalogError(err.message || "Couldn't load categories");
      } finally {
        setCatalogLoading(false);
      }
    })();
  }, [deliveryAddress]);

  if (locationLoading) {
    return null;
  }

  if (!deliveryAddress) {
    return <Redirect href="/address" />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.logo}>Vendu</Text>
        {!user ? (
          <Link href="/login" style={styles.loginLink}>
            Log in
          </Link>
        ) : (
          <Pressable onPress={logout}>
            <Text style={styles.loginLink}>Hi {user.name.split(" ")[0]} · Log out</Text>
          </Pressable>
        )}
      </View>

      <Pressable style={styles.addressBar} onPress={() => router.push("/address")}>
        <Text style={styles.pin}>📍</Text>
        <Text style={styles.addressText} numberOfLines={1}>
          {deliveryAddress.address}
        </Text>
        <Text style={styles.chevron}>⌄</Text>
      </Pressable>

      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Your market, delivered fast</Text>
        <Text style={styles.bannerSubtitle}>
          Fresh products from trusted vendors in your local markets.
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Shop by category</Text>

      {catalogLoading ? (
        <ActivityIndicator style={{ marginTop: 20 }} />
      ) : catalogError ? (
        <Text style={styles.error}>{catalogError}</Text>
      ) : (
        <FlatList
          data={categories}
          keyExtractor={(item) => item.name}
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
      )}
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
  bannerSubtitle: { color: "#555", lineHeight: 20 },
  sectionTitle: { fontSize: 16, fontWeight: "700", marginBottom: 12 },
  error: { color: "red", marginTop: 12 },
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