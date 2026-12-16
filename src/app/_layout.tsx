import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { Asset } from "expo-asset";
import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { AuthProvider } from "../context/AuthContext";
import { LocationProvider } from "../context/LocationContext";
import { CartProvider } from "../context/CartContext";
import { loadCatalog } from "../api/catalog";

SplashScreen.preventAutoHideAsync();

// Start the slow things while the splash screen is still showing:
// the big market photo used on several pages, and the product list (which
// also starts downloading every product photo). Pages then open with them ready.
Asset.loadAsync([require("../assets/images/market-hero.jpg")]).catch(() => {});
loadCatalog().catch(() => {});

export default function RootLayout() {
  return (
    <AuthProvider>
      <LocationProvider>
        <CartProvider>
          <AnimatedSplashOverlay />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#FFFFFF" } }}>
            {/* Home: nothing to swipe back to. */}
            <Stack.Screen name="index" options={{ gestureEnabled: false }} />
            {/* Checkout: no swipe back. The X button cancels the checkout, the bag icon edits the cart. */}
            <Stack.Screen name="checkout" options={{ gestureEnabled: false, fullScreenGestureEnabled: false }} />
            {/* Paid: no swiping back to the payment screen. */}
            <Stack.Screen name="order-confirmation" options={{ gestureEnabled: false, fullScreenGestureEnabled: false }} />
          </Stack>
        </CartProvider>
      </LocationProvider>
    </AuthProvider>
  );
}