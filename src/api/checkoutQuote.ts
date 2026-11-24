import { apiRequest } from "./client";

// ---------------------------------------------------------------------------
// Checkout quote: which market, which vendor, and that vendor's real prices.
//
// FRONTEND-ONLY FOR NOW. fetchVendorQuote() fakes the backend so the checkout
// screen can be built and tested. When the backend endpoint exists, replace
// the body of fetchVendorQuote() with one apiRequest call and keep the types:
//
//   return apiRequest("/checkout/quote", { method: "POST", body: JSON.stringify(req) });
//
// fetchMarkets() already uses the real GET /markets endpoint.
// ---------------------------------------------------------------------------

export type QuoteItem = {
  unitId: string;
  quantity: number;
  estimate: number; // Vendu's estimated price for ONE unit (from /browse)
};

export type QuoteRequest = {
  items: QuoteItem[];
  latitude?: number;
  longitude?: number;
  marketId?: string | null; // set when the customer picks a market themselves
  excludeVendorIds?: string[]; // vendors the customer already skipped with Reload
};

export type QuoteLine = { unitId: string; vendorPrice: number }; // price for ONE unit

export type VendorQuote = {
  market: { id: string; name: string };
  vendor: { id: string; name: string; phone: string | null };
  lines: QuoteLine[];
  vendorTotal: number; // sum of vendorPrice x quantity
  riderFee: number;
};

export type Market = { id: string; name: string; distanceKm: number | null };

// Thrown when no (other) vendor in the market has the whole cart.
export class NoVendorError extends Error {
  constructor(public marketName: string) {
    super(`No other vendor in ${marketName} has your full cart right now`);
    this.name = "NoVendorError";
  }
}

// ----- Markets (real endpoint, with a fallback so the UI still works offline) -----

const FALLBACK_MARKETS: Market[] = [
  { id: "mock-rumuokwuta", name: "Rumuokwuta Market", distanceKm: null },
  { id: "mock-mile3", name: "Mile 3 Market", distanceKm: null },
  { id: "mock-rumuokoro", name: "Rumuokoro Market", distanceKm: null },
];

export async function fetchMarkets(latitude?: number, longitude?: number): Promise<Market[]> {
  try {
    const query = latitude != null && longitude != null ? `?lat=${latitude}&lng=${longitude}` : "";
    const result = await apiRequest(`/markets${query}`);
    if (Array.isArray(result) && result.length > 0) {
      return result.map((m: any) => ({ id: m.id, name: m.name, distanceKm: m.distanceKm ?? null }));
    }
  } catch {
    // fall through to the placeholder list
  }
  return FALLBACK_MARKETS;
}

// ----- Mock vendor search (replace with the backend call later) -----

const MOCK_VENDORS = ["Mama Ngozi", "Iya Bisi Provisions", "Chinedu & Sons", "Aunty Blessing Stores"];
const MOCK_RIDER_FEE = 2500;
const MOCK_SEARCH_MS = 1800;

// Small stable hash so the same vendor always gives the same price for an item.
function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function roundTo50(n: number) {
  return Math.max(50, Math.round(n / 50) * 50);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchVendorQuote(req: QuoteRequest): Promise<VendorQuote> {
  const markets = await fetchMarkets(req.latitude, req.longitude);
  const market = (req.marketId && markets.find((m) => m.id === req.marketId)) || markets[0];

  await wait(MOCK_SEARCH_MS);

  const skipped = req.excludeVendorIds ?? [];
  const vendorName = MOCK_VENDORS.find((name) => !skipped.includes(`${market.id}:${name}`));
  if (!vendorName) throw new NoVendorError(market.name);
  const vendorId = `${market.id}:${vendorName}`;

  // Each vendor prices each item between 4% below and 8% above Vendu's estimate.
  const lines = req.items.map((item) => {
    const factor = 0.96 + (hash(vendorId + item.unitId) % 13) / 100;
    return { unitId: item.unitId, vendorPrice: roundTo50(item.estimate * factor) };
  });
  const vendorTotal = lines.reduce((sum, line, i) => sum + line.vendorPrice * req.items[i].quantity, 0);

  return {
    market: { id: market.id, name: market.name },
    vendor: { id: vendorId, name: vendorName, phone: null }, // real phone comes from the backend
    lines,
    vendorTotal,
    riderFee: MOCK_RIDER_FEE,
  };
}