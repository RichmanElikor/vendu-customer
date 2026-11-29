import { CustomerQuote } from "./payments";
import { CartItem } from "../context/CartContext";

// Checkout memory.
//
// When the customer leaves checkout (swipes back to the order page) and comes back,
// checkout shows the same vendor, prices and note instead of searching again.
// It only searches again when:
//   - the cart changed (items or quantities),
//   - the delivery address or the signed-in user changed,
//   - the customer tapped Reload or picked another market,
//   - the backend session is close to its 60-minute limit,
//   - or the payment screen said this checkout timed out.
//
// The payment screen also reads the quote from here so it opens instantly.

const SESSION_MAX_MS = 55 * 60 * 1000; // backend sessions last 60 minutes; stop reusing a little earlier

export type SavedCheckout = {
  quote: CustomerQuote;
  note: string;
  market: { id: string; name: string } | null; // a market the customer picked, if any
  cartKey: string;
  addressKey: string;
  userId: string;
  sessionStartedAt: number;
};

let saved: SavedCheckout | null = null;

// A short text that changes whenever the cart's items or quantities change.
export function cartKeyOf(items: CartItem[]) {
  return items
    .map((i) => `${i.unitId}:${i.quantity}`)
    .sort()
    .join("|");
}

export function addressKeyOf(address?: string | null, lat?: number | null, lng?: number | null) {
  return `${address ?? ""}|${lat ?? ""}|${lng ?? ""}`;
}

// Called by checkout whenever the quote, note or picked market changes.
export function saveCheckout(next: Omit<SavedCheckout, "sessionStartedAt">) {
  const sameSession = saved && saved.quote.sessionId === next.quote.sessionId;
  saved = { ...next, sessionStartedAt: sameSession ? saved!.sessionStartedAt : Date.now() };
}

// The saved checkout, if it still matches this cart, address and user.
export function restoreCheckout(cartKey: string, addressKey: string, userId: string | undefined): SavedCheckout | null {
  if (!saved || !userId) return null;
  const fresh = Date.now() - saved.sessionStartedAt < SESSION_MAX_MS;
  if (fresh && saved.cartKey === cartKey && saved.addressKey === addressKey && saved.userId === userId) return saved;
  return null;
}

// What's saved right now (used by checkout when it comes back into view).
export function peekCheckout(): SavedCheckout | null {
  return saved;
}

// The payment screen got a newer quote (price changed, or the 10-minute hold ended).
export function updateCheckoutQuote(quote: CustomerQuote) {
  if (saved && saved.quote.sessionId === quote.sessionId) saved = { ...saved, quote };
}

// Paid, or timed out: next checkout starts fresh.
export function forgetCheckout() {
  saved = null;
}

// ---- used by the payment screen ----

let last: CustomerQuote | null = null;

export function rememberQuote(quote: CustomerQuote) {
  last = quote;
  updateCheckoutQuote(quote);
}

export function cachedQuote(quoteId?: string): CustomerQuote | null {
  if (!quoteId) return null;
  if (saved && saved.quote.quoteId === quoteId) return saved.quote;
  return last && last.quoteId === quoteId ? last : null;
}