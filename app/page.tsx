import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { CATEGORIES, money, type LotPublic } from "@/lib/format";
import Countdown from "@/components/Countdown";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string; view?: string; q?: string }>;
}) {
  const { cat, view, q } = await searchParams;
  const supabase = await supabaseServer();
  let query = supabase.from("lots_public").select("*");
  if (view === "past") query = query.in("status", ["sold", "unsold", "ended"]).order("ends_at", { ascending: false }).limit(60);
  else query = query.eq("status", "live").order("ends_at", { ascending: true });
  if (cat && CATEGORIES[cat]) query = query.eq("category", cat);
  if (q) query = query.ilike("title", `%${q}%`);
  const { data, error } = await query;
  const lots = (data || []) as LotPublic[];

  const link = (params: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ cat, view, q, ...params }).forEach(([k, v]) => v && p.set(k, v));
    const s = p.toString();
    return s ? `/?${s}` : "/";
  };

  return (
    <>
      {view !== "past" && !cat && !q && (
        <section className="panel" style={{ marginBottom: 20 }}>
          <h2 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>A Collector&apos;s Downsizing</h2>
          <p style={{ margin: 0 }}>
            Chinese and American antiques, jade, porcelain, gold and silver from a private collection assembled in
            Hong Kong and China between 1993 and 2001 by an American building designer and Columbia University GSAPP
            alum. The collection is being offered in a continuing series of timed online auctions until all of it is
            sold. Low starting bids; every piece described honestly, condition included.
          </p>
        </section>
      )}
      <h1 style={{ marginTop: 0 }}>{view === "past" ? "Past results" : "Current auctions"}</h1>
      <div className="filters ui">
        <Link className={`chip ${!cat ? "active" : ""}`} href={link({ cat: undefined })}>All</Link>
        {Object.entries(CATEGORIES).map(([k, v]) => (
          <Link key={k} className={`chip ${cat === k ? "active" : ""}`} href={link({ cat: k })}>{v}</Link>
        ))}
        <span style={{ flex: 1 }} />
        <Link className="chip" href={link({ view: view === "past" ? undefined : "past" })}>
          {view === "past" ? "← Current auctions" : "Past results"}
        </Link>
        <form action="/" style={{ display: "flex", gap: 6 }}>
          {cat && <input type="hidden" name="cat" value={cat} />}
          {view && <input type="hidden" name="view" value={view} />}
          <input name="q" defaultValue={q} placeholder="Search…" style={{ width: 180, padding: "6px 10px", fontSize: 13 }} />
        </form>
      </div>

      {error && <div className="notice err">Could not load lots: {error.message}</div>}
      {!error && lots.length === 0 && <p className="small">No lots to show right now.</p>}

      <div className="grid">
        {lots.map((l) => (
          <Link key={l.id} href={`/lot/${l.id}`} className="card">
            <div className="img" style={{ backgroundImage: l.images?.[0] ? `url("${l.images[0]}")` : undefined }} />
            <div className="body">
              <div className="small">Lot {l.lot_number} · {CATEGORIES[l.category]}{l.sale_name ? ` · ${l.sale_name}` : ""}</div>
              <div className="title">{l.title}</div>
              <div className="meta">
                <div>
                  <div className="price">{money(l.current_price ?? l.starting_price)}</div>
                  <div className="small">
                    {l.status === "sold" ? "Sold" : l.status === "unsold" ? "Passed" : `${l.bid_count} bid${l.bid_count === 1 ? "" : "s"}`}
                  </div>
                </div>
                {l.status === "live" && <Countdown endsAt={l.ends_at} startsAt={l.starts_at} />}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
