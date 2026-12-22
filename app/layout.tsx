import "./globals.css";
import Link from "next/link";
import type { Metadata } from "next";
import { getUserAndProfile } from "@/lib/supabase/server";
import { Analytics } from "@vercel/analytics/next";

const SITE = process.env.NEXT_PUBLIC_SITE_NAME || "Auctions";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://lg-auctions.vercel.app"),
  title: { default: `${SITE} — Chinese & American Antiques, Gold and Silver`, template: `%s | ${SITE}` },
  description:
    "A collector's downsizing: Chinese and American antiques, jade, porcelain, gold and silver from a private collection assembled in Hong Kong and China 1993–2001, offered in continuing timed online auctions until all is sold. Low starting bids.",
  openGraph: { siteName: SITE, type: "website" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getUserAndProfile();
  return (
    <html lang="en">
      <body>
        <header className="header">
          <div className="container">
            <Link href="/" className="brand">{SITE}</Link>
            <nav className="nav">
              <Link href="/">Auctions</Link>
              <Link href="/terms">Terms</Link>
              {profile?.is_admin && <Link href="/admin">Admin</Link>}
              {user ? (
                <>
                  <Link href="/account">My account</Link>
                  <form action="/auth/signout" method="post" style={{ display: "inline" }}>
                    <button className="secondary" style={{ padding: "6px 12px", fontSize: 13 }}>Sign out</button>
                  </form>
                </>
              ) : (
                <Link href="/login">Sign in / Register</Link>
              )}
            </nav>
          </div>
        </header>
        <main>
          <div className="container">{children}</div>
        </main>
        <footer className="footer">
          <div className="container">
            © {new Date().getFullYear()} {SITE}. All bids are binding. A buyer&apos;s premium applies. See <Link href="/terms">auction terms</Link>.
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
