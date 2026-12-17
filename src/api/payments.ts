import { apiRequest } from "./client";

// ---- Types (match the backend's responses) ----

export type QuoteLine = {
  unitId: string;
  name: string;
  imageUrl: string | null;
  unitLabel: string;
  unitDetail: string | null;
  quantity: number;
  unitPrice: number;
  estimatePrice: number;
  lineTotal: number;
};

// A cart item this vendor doesn't have. It is left out of the price and the order.
export type MissingItem = {
  unitId: string;
  name: string;
  imageUrl: string | null;
  unitLabel: string;
  unitDetail: string | null;
  quantity: number;
  estimatePrice: number | null;
};

export type QuoteRider = {
  id: string;
  name: string;
  distanceKm: number | null; // from the rider to the market
  etaMinutes: number | null; // to reach the market
  busy?: boolean; // finishing a delivery: booked to come next, sent as soon as they finish
};

export type CustomerQuote = {
  sessionId: string;
  quoteId: string;
  expiresAt: string;
  market: { id: string; name: string };
  vendor: { id: string; name: string; phone: string | null };
  lines: QuoteLine[];
  subtotal: number; // vendor prices
  estimateTotal: number;
  deltaPercent: number;
  serviceFee: number;
  riderFee: number; // paid to the rider on delivery, not in the app
  total: number;
  priceFlagged: boolean;
  quotesRemaining: number;
  // The rider matched with this checkout, nearest to the market (busy: finishing a
  // delivery, comes next). null only when no rider is online: checkout keeps searching.
  rider?: QuoteRider | null;
  riderSearchesRemaining?: number;
  missing?: MissingItem[]; // empty when the vendor has the whole cart
  coverage?: number; // share of the cart this vendor has (1 = everything; at least 0.7)
  status?: string;
  orderId?: string | null;
};

export type PaymentMethod = "CARD" | "BANK_TRANSFER";

export type PayResult = {
  orderId: string;
  reference: string;
  authorizationUrl: string;
  method: PaymentMethod;
  amount: number; // charged now: items + service fee
  deliveryFee: number; // paid to the rider on delivery
  payBy: string;
};

export type PaymentState = {
  state: "PAID" | "PENDING" | "FAILED" | "CANCELLED";
  reference: string;
  paymentStatus: string;
  method: PaymentMethod;
  amount: number;
  orderId: string;
  orderStatus: string;
  deliveryFee: number;
};

// What the customer pays in the app now. The rider fee is paid at the door.
export const amountDueNow = (q: CustomerQuote) => Math.round((q.subtotal + q.serviceFee) * 100) / 100;

// ---- Calls ----

export function getQuote(quoteId: string): Promise<CustomerQuote> {
  return apiRequest(`/checkout/quotes/${quoteId}`);
}

// Accepts the quote (the backend re-checks the vendor's price) and opens a
// Paystack checkout. Throws ApiError with code PRICE_CHANGED or QUOTE_EXPIRED
// and data.quote holding the new quote when the price moved.
export function payForQuote(
  quoteId: string,
  body: { method: PaymentMethod; note?: string | null; returnUrl?: string }
): Promise<PayResult> {
  return apiRequest(`/checkout/quotes/${quoteId}/pay`, { method: "POST", body: JSON.stringify(body) });
}

export function getPaymentStatus(reference: string): Promise<PaymentState> {
  return apiRequest(`/payments/${encodeURIComponent(reference)}`);
}