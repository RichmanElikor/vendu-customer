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
// detailed = false when the phone only knew the area (e.g. just "Obia/Akpor").
const isPlusCode = (s?: string | null) => !!s && /^[A-Z0-9]{4,}\+[A-Z0-9]{2,}/i.test(s);

function fromPhone(place: Location.LocationGeocodedAddress | undefined): { text: string; detailed: boolean } | null {
  if (!place) return null;

  // Android gives a full formatted address: keep its first parts.
  if (place.formattedAddress && !isPlusCode(place.formattedAddress)) {
    const parts = place.formattedAddress
      .split(",")
      .map((p) => p.trim())
      .filter((p) => p && !/^\d{5,6}$/.test(p) && p !== "Nigeria" && !isPlusCode(p));
    if (parts.length >= 2) return { text: parts.slice(0, 3).join(", "), detailed: true };
  }

  const street = [place.streetNumber, place.street].filter(Boolean).join(" ");
  const name = isPlusCode(place.name) || place.name === place.streetNumber || place.name === place.subregion ? null : place.name;
  const detailed = !!(street || name || place.district);
  const parts = [name, street || null, place.district, place.city, place.subregion].filter(
    (p): p is string => !!p && !isPlusCode(p)
  );
  const unique = Array.from(new Set(parts));
  return unique.length > 0 ? { text: unique.slice(0, 3).join(", "), detailed } : null;
}

// OpenStreetMap's free reverse geocoder. Used when the phone only knows the area,
// which happens often for Port Harcourt streets on iPhones.
async function fromOpenStreetMap(latitude: number, longitude: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${latitude}&lon=${longitude}`,
      { headers: { "User-Agent": "VenduApp/1.0 (delivery address)", "Accept-Language": "en" } }
    );
    if (!res.ok) return null;
    const a = (await res.json())?.address;
    if (!a) return null;
    const street = [a.house_number, a.road].filter(Boolean).join(" ");
    const area = a.suburb || a.neighbourhood || a.quarter || a.village || a.hamlet;
    const city = a.city || a.town || a.county;
    const parts = Array.from(new Set([street, area, city].filter(Boolean)));
    return parts.length >= 2 ? parts.join(", ") : null;
  } catch {
    return null;
  }
}

export async function describeLocation(latitude: number, longitude: number) {
  let phone: { text: string; detailed: boolean } | null = null;
  try {
    const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
    phone = fromPhone(place);
  } catch {
    // no geocoder (e.g. web): try OpenStreetMap
  }
  if (phone?.detailed) return phone.text;
  return (await fromOpenStreetMap(latitude, longitude)) ?? phone?.text ?? "Current location";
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

  // Sets the delivery address from a GPS position.
  //   force:       always use this position (the customer just tapped "Use my current location")
  //   labelOnly:   the phone hasn't really moved: keep the saved coordinates, only refresh
  //                the address text (fixes addresses saved as just the area, e.g. "Obia/Akpor")
  async function applyPosition(latitude: number, longitude: number, { force = false, labelOnly = false } = {}) {
    const prev = current.current;
    const barelyMoved =
      !!prev?.isLiveLocation &&
      prev.latitude != null &&
      prev.longitude != null &&
      metresBetween(prev.latitude, prev.longitude, latitude, longitude) < MOVE_THRESHOLD_M;
    if (!force && barelyMoved && !labelOnly) return;

    // Keep the saved point when the phone barely moved, so checkout doesn't restart for GPS wobble.
    const lat = !force && barelyMoved ? (prev!.latitude as number) : latitude;
    const lng = !force && barelyMoved ? (prev!.longitude as number) : longitude;
    const address = await describeLocation(lat, lng);

    // The customer may have typed an address while we were looking it up: don't overwrite it.
    if (!force && current.current && !current.current.isLiveLocation) return;
    const now = current.current;
    if (now && now.address === address && now.latitude === lat && now.longitude === lng) return; // nothing changed
    await setDeliveryAddress({ address, isLiveLocation: true, latitude: lat, longitude: lng });
  }

  async function locateMe(ask = true) {
    try {
      const perm = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
      if (perm.status !== "granted") return false;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await applyPosition(pos.coords.latitude, pos.coords.longitude, { force: true });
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
        // The first fix after the app opens also refreshes the address text.
        let first = true;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 100, timeInterval: 30000 },
          (pos) => {
            applyPosition(pos.coords.latitude, pos.coords.longitude, { labelOnly: first });
            first = false;
          }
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