import { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";

export type DeliveryAddress = {
  address: string;
  isLiveLocation: boolean; // true = follows the phone's GPS ("use my location"), false = typed by the customer
  latitude?: number;
  longitude?: number;
};

type LocationContextType = {
  deliveryAddress: DeliveryAddress | null;
  isLoading: boolean; // true while we check AsyncStorage on app start
  setDeliveryAddress: (addr: DeliveryAddress) => Promise<void>;
  clearDeliveryAddress: () => Promise<void>;
  // Reads the phone's position now (asks for permission when ask=true) and sets it
  // as the delivery address. Returns false if permission was refused or GPS failed.
  locateMe: (ask?: boolean) => Promise<boolean>;
};

const STORAGE_KEY = "vendu_delivery_address";

// The delivery address only follows the phone when it has moved at least this far.
// Small GPS wobble would otherwise restart the vendor search on checkout.
const MOVE_THRESHOLD_M = 250;

const LocationContext = createContext<LocationContextType | undefined>(undefined);

// Straight-line distance in metres.
function metresBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// A short, readable address from the phone's reverse geocode,
// e.g. "12 Chikwe Street, Rumuokwuta, Port Harcourt".
export function describePlace(place: Location.LocationGeocodedAddress | undefined) {
  if (!place) return "Current location";
  const isPlusCode = (s?: string | null) => !!s && /^[A-Z0-9]{4,}\+[A-Z0-9]{2,}/i.test(s);

  // Android gives a full formatted address: keep its first parts.
  if (place.formattedAddress && !isPlusCode(place.formattedAddress)) {
    const parts = place.formattedAddress
      .split(",")
      .map((p) => p.trim())
      .filter((p) => p && !/^\d{5,6}$/.test(p) && p !== "Nigeria" && !isPlusCode(p));
    if (parts.length > 0) return parts.slice(0, 3).join(", ");
  }

  const street = [place.streetNumber, place.street].filter(Boolean).join(" ");
  const parts = [
    isPlusCode(place.name) || place.name === place.streetNumber ? null : place.name,
    street || null,
    place.district,
    place.city,
    place.subregion, // LGA, only as a last resort (e.g. "Obia/Akpor")
  ].filter((p): p is string => !!p && !isPlusCode(p));
  const unique = Array.from(new Set(parts));
  return unique.length > 0 ? unique.slice(0, 3).join(", ") : "Current location";
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const [deliveryAddress, setDeliveryAddressState] = useState<DeliveryAddress | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const current = useRef<DeliveryAddress | null>(null);
  current.current = deliveryAddress;

  // On app start, check if we already have a saved address
  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          setDeliveryAddressState(JSON.parse(stored));
        }
      } catch (e) {
        console.warn("Failed to load saved address", e);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  async function setDeliveryAddress(addr: DeliveryAddress) {
    setDeliveryAddressState(addr);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(addr));
  }

  async function clearDeliveryAddress() {
    setDeliveryAddressState(null);
    await AsyncStorage.removeItem(STORAGE_KEY);
  }

  // Sets the delivery address from a GPS position, unless the phone has barely moved.
  async function applyPosition(latitude: number, longitude: number, force = false) {
    const prev = current.current;
    if (
      !force &&
      prev?.isLiveLocation &&
      prev.latitude != null &&
      prev.longitude != null &&
      metresBetween(prev.latitude, prev.longitude, latitude, longitude) < MOVE_THRESHOLD_M
    ) {
      return;
    }
    let address = "Current location";
    try {
      const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
      address = describePlace(place);
    } catch {
      // keep "Current location"; the coordinates are what the backend uses
    }
    // The customer may have typed an address while we were geocoding: don't overwrite it.
    if (!force && current.current && !current.current.isLiveLocation) return;
    await setDeliveryAddress({ address, isLiveLocation: true, latitude, longitude });
  }

  async function locateMe(ask = true) {
    try {
      const perm = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
      if (perm.status !== "granted") return false;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await applyPosition(pos.coords.latitude, pos.coords.longitude, true);
      return true;
    } catch {
      return false;
    }
  }

  // Follow the phone while the address is "my current location" and permission is
  // already granted (never asks here). Typed addresses are left alone.
  const live = !!deliveryAddress?.isLiveLocation;
  useEffect(() => {
    if (isLoading || !live) return;
    let sub: Location.LocationSubscription | null = null;
    let stopped = false;
    let starting = false;

    async function start() {
      if (starting || sub) return;
      starting = true;
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== "granted" || stopped) return;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 100, timeInterval: 30000 },
          (pos) => applyPosition(pos.coords.latitude, pos.coords.longitude)
        );
        if (stopped) stop();
      } catch {
        // location services off: keep the last known address
      } finally {
        starting = false;
      }
    }
    function stop() {
      sub?.remove();
      sub = null;
    }

    start();
    // Pause in the background, resume when the app comes back.
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        start();
      } else {
        stop();
      }
    });
    return () => {
      stopped = true;
      stop();
      appState.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, live]);

  return (
    <LocationContext.Provider
      value={{ deliveryAddress, isLoading, setDeliveryAddress, clearDeliveryAddress, locateMe }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error("useLocation must be used inside a LocationProvider");
  }
  return context;
}