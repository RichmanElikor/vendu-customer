import { Image } from "expo-image";
import { apiRequest } from "./client";

// The products customers can order (GET /browse), shared by the home and order pages.
// Kept in memory so moving between pages is instant; refreshed in the background.

export type Unit = { id: string; label: string; detail: string | null; price: number };
export type Product = {
  id: string;
  name: string;
  category: string | null;
  imageUrl: string | null;
  units: Unit[];
};

let cached: Product[] | null = null;
let inFlight: Promise<Product[]> | null = null;

// What we already have, if anything (no network).
export function peekCatalog(): Product[] | null {
  return cached;
}

// Fresh list from the server. Several callers at once share one request.
export function loadCatalog(): Promise<Product[]> {
  if (inFlight) return inFlight;
  inFlight = apiRequest("/browse")
    .then((data) => {
      const products: Product[] = Array.isArray(data) ? data.filter((p: Product) => p.units?.length > 0) : [];
      cached = products;
      // Start downloading product photos now, so they're ready when shown.
      const urls = products.map((p) => p.imageUrl).filter(Boolean) as string[];
      if (urls.length > 0) Image.prefetch(urls, "memory-disk").catch(() => {});
      return products;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}