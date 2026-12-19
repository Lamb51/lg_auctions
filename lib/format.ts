export const money = (n: number | string | null | undefined) =>
  n == null ? "—" : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD" });

export const CATEGORIES: Record<string, string> = {
  chinese_antique: "Chinese Antiques",
  american_antique: "American Antiques",
  gold: "Gold",
  silver: "Silver",
  other: "Other",
};

export function bidIncrement(p: number) {
  if (p < 100) return 5;
  if (p < 500) return 10;
  if (p < 1000) return 25;
  if (p < 5000) return 50;
  if (p < 10000) return 100;
  if (p < 25000) return 250;
  if (p < 100000) return 500;
  return 1000;
}

export type LotPublic = {
  id: string;
  lot_number: number;
  title: string;
  description: string;
  category: string;
  period: string | null;
  origin: string | null;
  dimensions: string | null;
  condition_report: string | null;
  provenance: string | null;
  metal_weight_grams: number | null;
  metal_purity: string | null;
  images: string[];
  starting_price: number;
  buyers_premium_pct: number;
  shipping_note: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  current_price: number | null;
  bid_count: number;
  has_reserve: boolean;
  reserve_met: boolean;
  sale_name: string | null;
};
