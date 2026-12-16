import { apiRequest } from "./client";
import { CustomerQuote } from "./payments";

// Checkout: the backend finds the market, the vendor AND the nearest rider, and
// returns a real quote (with a quoteId the payment screen can pay for).
// Every call sends the CURRENT cart, so the server always prices the latest version.

export type Market = { id: string; name: string; distanceKm: number | null };

export type CartLine = { unitId: string; quantity: number };

export type CheckoutRequest = {
  items: CartLine[];
  deliveryAddress: string;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  preferredMarketId?: string | null; // set when the customer picks a market themselves
};

// First quote. Starts a new checkout on the backend.
export function startCheckout(body: CheckoutRequest): Promise<CustomerQuote> {
  return apiRequest("/checkout/sessions", { method: "POST", body: JSON.stringify(body) });
}

// "Another vendor": the next vendor in the same checkout, for the current cart.
// If they're in another market, the rider and delivery fee change with it.
// If nobody else qualifies (NO_OTHER_VENDOR) or the limit is reached (QUOTE_LIMIT),
// the backend sends the current quote back in error.data.quote when there is one.
export function nextVendor(sessionId: string, items: CartLine[]): Promise<CustomerQuote> {
  return apiRequest(`/checkout/sessions/${sessionId}/next`, { method: "POST", body: JSON.stringify({ items }) });
}

// "Another rider": the next nearest free rider to the same market. Same vendor and
// prices. Fails with NO_OTHER_RIDER / NO_RIDER / RIDER_LIMIT, with data.quote = the
// current quote, when there's nobody else.
export function nextRider(sessionId: string): Promise<CustomerQuote> {
  return apiRequest(`/checkout/sessions/${sessionId}/rider`, { method: "POST" });
}

// The cart was edited from checkout ("Proceed"): the SAME vendor's prices for the
// new cart, read from the database. Doesn't use up a vendor search.
// Fails with code VENDOR_MISSING_ITEMS (data.missingUnitIds) when that vendor
// no longer has enough of the cart.
export function updateCart(sessionId: string, items: CartLine[]): Promise<CustomerQuote> {
  return apiRequest(`/checkout/sessions/${sessionId}/cart`, { method: "POST", body: JSON.stringify({ items }) });
}

// The X button on checkout: the vendor and rider aren't kept waiting on this quote.
export function declineQuote(quoteId: string): Promise<unknown> {
  return apiRequest(`/checkout/quotes/${quoteId}/decline`, { method: "POST" });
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