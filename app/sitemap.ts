import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://lg-auctions.vercel.app";
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/terms`, changeFrequency: "monthly", priority: 0.3 },
  ];
  try {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    const { data } = await supabase.from("lots_public").select("id, ends_at").order("ends_at", { ascending: false }).limit(2000);
    for (const l of data || []) {
      entries.push({ url: `${base}/lot/${l.id}`, lastModified: l.ends_at, changeFrequency: "daily", priority: 0.7 });
    }
  } catch {
    /* sitemap still lists the home page */
  }
  return entries;
}
