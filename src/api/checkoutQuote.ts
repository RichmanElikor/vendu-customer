import { apiRequest } from "./client";
import { CustomerQuote } from "./payments";

// Checkout: the backend finds the market and vendor and returns a real quote
// (with a quoteId the payment screen can pay for).

export type Market = { id: string; name: string; distanceKm: number | null };

export type CheckoutRequest = {
  items: { unitId: string; quantity: number }[];
  deliveryAddress: string;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  preferredMarketId?: string | null; // set when the customer picks a market themselves
};

// First quote. Starts a new checkout on the backend.
export function startCheckout(body: CheckoutRequest): Promise<CustomerQuote> {
  return apiRequest("/checkout/sessions", { method: "POST", body: JSON.stringify(body) });
}

// The reload button: the next vendor in the same checkout.
// If nobody else qualifies (NO_OTHER_VENDOR) or the limit is reached (QUOTE_LIMIT),
// the backend sends the current quote back in error.data.quote.
export function nextVendor(sessionId: string): Promise<CustomerQuote> {
  return apiRequest(`/checkout/sessions/${sessionId}/next`, { method: "POST" });
}

// Active markets, nearest first when we know where the customer is.
export async function fetchMarkets(latitude?: number, longitude?: number): Promise<Market[]> {
  try {
    const query = latitude != null && longitude != null ? `?lat=${latitude}&lng=${longitude}` : "";
    const result = await apiRequest(`/markets${query}`);
    return Array.isArray(result)
      ? result.map((m: any) => ({ id: m.id, name: m.name, distanceKm: m.distanceKm ?? null }))
      : [];
  } catch {
    return [];
  }
}