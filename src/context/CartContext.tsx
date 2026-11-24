import { createContext, useContext, useState, ReactNode } from "react";

// One line in the cart = one product in ONE unit (e.g. Garri, Paint).
// The price shown here is only for display. The server recalculates
// the real price when the order is placed.
export type CartItem = {
  unitId: string;
  productId: string;
  name: string;
  unitLabel: string; // "Bag", "Paint", "Cup"
  unitDetail?: string | null; // "50kg"
  price: number;
  quantity: number; // goes up in halves: 0.5, 1, 1.5 ...
};

// Set when the customer taps Rebook on a past order.
export type PreferredVendor = { id: string; name: string };

type CartContextType = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  updateQuantity: (unitId: string, quantity: number) => void;
  removeItem: (unitId: string) => void;
  removeItems: (unitIds: string[]) => void;
  clearCart: () => void;
  total: number;
  count: number; // number of different PRODUCTS (not units)
  preferredVendor: PreferredVendor | null;
  setPreferredVendor: (v: PreferredVendor | null) => void;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [preferredVendor, setPreferredVendor] = useState<PreferredVendor | null>(null);

  function addItem(item: Omit<CartItem, "quantity">, quantity = 1) {
    setItems((prev) => {
      const existing = prev.find((i) => i.unitId === item.unitId);
      if (existing) {
        return prev.map((i) =>
          i.unitId === item.unitId ? { ...i, quantity: i.quantity + quantity } : i
        );
      }
      return [...prev, { ...item, quantity }];
    });
  }

  function updateQuantity(unitId: string, quantity: number) {
    if (quantity < 0.5) {
      removeItem(unitId);
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.unitId === unitId ? { ...i, quantity } : i))
    );
  }

  function removeItem(unitId: string) {
    setItems((prev) => prev.filter((i) => i.unitId !== unitId));
  }

  function removeItems(unitIds: string[]) {
    setItems((prev) => prev.filter((i) => !unitIds.includes(i.unitId)));
  }

  function clearCart() {
    setItems([]);
  }

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  // 2 bags of rice = 1 product. Rice + garri = 2 products.
  const count = new Set(items.map((i) => i.productId)).size;

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        updateQuantity,
        removeItem,
        removeItems,
        clearCart,
        total,
        count,
        preferredVendor,
        setPreferredVendor,
      }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used inside a CartProvider");
  }
  return context;
}