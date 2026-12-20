import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://lg-auctions.vercel.app";
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/pay", "/api", "/auth", "/login"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
