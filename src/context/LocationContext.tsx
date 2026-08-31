import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

type DeliveryAddress = {
  address: string;
  isLiveLocation: boolean; // true = GPS-tracked ("use my location"), false = manually entered
  latitude?: number;
  longitude?: number;
};

type LocationContextType = {
  deliveryAddress: DeliveryAddress | null;
  isLoading: boolean; // true while we check AsyncStorage on app start
  setDeliveryAddress: (addr: DeliveryAddress) => Promise<void>;
  clearDeliveryAddress: () => Promise<void>;
};

const STORAGE_KEY = "vendu_delivery_address";

const LocationContext = createContext<LocationContextType | undefined>(undefined);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [deliveryAddress, setDeliveryAddressState] = useState<DeliveryAddress | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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

  return (
    <LocationContext.Provider
      value={{ deliveryAddress, isLoading, setDeliveryAddress, clearDeliveryAddress }}>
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